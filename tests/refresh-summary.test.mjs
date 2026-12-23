import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { collectProviderDiagnostics, reportProviderOutcome, PROVIDER_SUMMARY_HEADER } from '../server/jobSources/providerDiagnostics.ts';
import { fetchGreenhouseJobs } from '../server/jobSources/greenhouse.ts';
import { fetchLeverJobs } from '../server/jobSources/lever.ts';

const counts = {received:1,accepted:1,skipped:0};
async function quiet(run) {
  const log=mock.method(console,'info',() => {});
  try {return await run();} finally {log.mock.restore();}
}

test('partial provider failure retains valid jobs with a private-data-free summary', async () => {
  const fetchStub=mock.method(globalThis,'fetch',async url => url.includes('greenhouse')
    ? Response.json({jobs:[{id:1,title:'Developer',absolute_url:'https://example.test/private-token'}]})
    : new Response('secret-provider-error',{status:503}));
  try {
    const {result,summary}=await quiet(() => collectProviderDiagnostics(async () => {
      const batches=await Promise.all([fetchGreenhouseJobs('secret-org'),fetchLeverJobs('secret-org')]);
      return batches.flat();
    }));
    assert.equal(result.length,1);
    assert.deepEqual(summary,{coverage:'greenhouse_lever_ashby',status:'partial',attempted:2,successful:1,failed:1,skipped:0});
    assert.ok(!JSON.stringify(summary).includes('secret'));
  } finally {fetchStub.mock.restore();}
});

test('empty successful, skipped, unavailable and not-attempted outcomes are distinct', async () => {
  await quiet(async () => {
    for (const [outcome,expected] of [['ok','ok'],['invalid_entries','partial'],['timeout','unavailable']]) {
      const {result,summary}=await collectProviderDiagnostics(async () => {
        reportProviderOutcome('ashby',outcome,outcome==='invalid_entries'?{received:1,accepted:0,skipped:1}:undefined);
        return [];
      });
      assert.deepEqual(result,[]);assert.equal(summary.status,expected);
    }
    const {summary}=await collectProviderDiagnostics(async () => []);
    assert.equal(summary.status,'not_attempted');assert.equal(summary.attempted,0);
  });
});

test('concurrent refresh scopes do not mix counts', async () => {
  await quiet(async () => {
    const results=await Promise.all([
      collectProviderDiagnostics(async () => {
        reportProviderOutcome('greenhouse','ok',counts);
        await new Promise(resolve => setImmediate(resolve));
        reportProviderOutcome('lever','timeout'); return ['first'];
      }),
      collectProviderDiagnostics(async () => {
        await new Promise(resolve => setImmediate(resolve));
        reportProviderOutcome('ashby','ok',counts); return ['second'];
      }),
    ]);
    assert.equal(results[0].summary.attempted,2);assert.equal(results[0].summary.failed,1);
    assert.equal(results[1].summary.attempted,1);assert.equal(results[1].summary.failed,0);
  });
});

test('a failed refresh propagates its error and cannot contaminate a later scope', async () => {
  await quiet(async () => {
    await assert.rejects(collectProviderDiagnostics(async () => {
      reportProviderOutcome('ashby','request_error');throw new Error('fixture');
    }),/fixture/);
    const {summary}=await collectProviderDiagnostics(async () => []);
    assert.equal(summary.attempted,0);
  });
});

test('local HTTP response carries summary header while preserving array body', {timeout:3000}, async () => {
  const server=createServer(async (_req,res) => {
    const {result,summary}=await quiet(() => collectProviderDiagnostics(async () => {
      reportProviderOutcome('greenhouse','ok',counts);reportProviderOutcome('lever','http_error');
      return [{id:'fixture-job'}];
    }));
    res.setHeader(PROVIDER_SUMMARY_HEADER,JSON.stringify(summary));
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try {
    const response=await fetch(`http://127.0.0.1:${server.address().port}`,{signal:AbortSignal.timeout(2000)});
    assert.deepEqual(await response.json(),[{id:'fixture-job'}]);
    assert.equal(JSON.parse(response.headers.get(PROVIDER_SUMMARY_HEADER)).status,'partial');
  } finally {server.closeAllConnections();await new Promise(resolve => server.close(resolve));}
});
