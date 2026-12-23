import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { fetchGreenhouseJobs } from '../.test-build/greenhouse.mjs';
import { fetchLeverJobs } from '../.test-build/lever.mjs';
import { fetchAshbyJobs } from '../.test-build/ashby.mjs';

const secret = 'sensitive-org-token';
const providers = [
  {name:'greenhouse', run:fetchGreenhouseJobs, pack:jobs => ({jobs}),
    valid:{id:1,title:secret,absolute_url:`https://example.test/${secret}`,content:secret}},
  {name:'lever', run:fetchLeverJobs, pack:jobs => jobs,
    valid:{id:1,text:secret,applyUrl:`https://example.test/${secret}`,description:secret,createdAt:0}},
  {name:'ashby', run:fetchAshbyJobs, pack:jobs => ({jobs}),
    valid:{id:1,title:secret,jobBoardUrl:`https://example.test/${secret}`,jobDescriptionHtml:secret}},
];

for (const provider of providers) {
  test(`${provider.name}: reports empty, skipped and failure outcomes without raw data`, async () => {
    const cases = [
      {response:() => Response.json(provider.pack([])), outcome:'ok', counts:{received:0,accepted:0,skipped:0}},
      {response:() => Response.json(provider.pack([provider.valid,null,{}])), outcome:'invalid_entries', counts:{received:3,accepted:1,skipped:2}},
      {response:() => Response.json(provider.pack([null,{}])), outcome:'invalid_entries', counts:{received:2,accepted:0,skipped:2}},
      {response:() => Response.json({unexpected:secret}), outcome:'invalid_payload'},
      {response:() => new Response(secret,{status:503}), outcome:'http_error'},
      {response:() => new Response(secret), outcome:'parse_error'},
      {response:() => { throw new Error(`https://example.test/${secret}`); }, outcome:'request_error'},
      {response:() => { throw new DOMException(secret,'AbortError'); }, outcome:'aborted'},
    ];
    for (const item of cases) {
      const logs = [];
      const info = mock.method(console,'info',(...args) => logs.push(args));
      const errors = mock.method(console,'error',(...args) => logs.push(args));
      const fetchStub = mock.method(globalThis,'fetch',item.response);
      try {
        await provider.run(secret);
        assert.deepEqual(logs, [[{event:'job_source_result',provider:provider.name,outcome:item.outcome,...item.counts}]]);
        assert.ok(!JSON.stringify(logs).includes(secret));
      } finally {info.mock.restore();errors.mock.restore();fetchStub.mock.restore();}
    }
  });

  test(`${provider.name}: logging failure cannot discard valid jobs`, async () => {
    const info = mock.method(console,'info',() => { throw new Error('sink unavailable'); });
    const fetchStub = mock.method(globalThis,'fetch',async () => Response.json(provider.pack([provider.valid])));
    try { assert.equal((await provider.run(secret)).length,1); }
    finally {info.mock.restore();fetchStub.mock.restore();}
  });
}
