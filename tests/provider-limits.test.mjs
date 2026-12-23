import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readProviderJson, createProviderSignal, PROVIDER_MAX_BYTES, PROVIDER_TIMEOUT_MS } from '../.test-build/readProviderJson.mjs';
import { fetchGreenhouseJobs } from '../.test-build/greenhouse.mjs';
import { fetchLeverJobs } from '../.test-build/lever.mjs';
import { fetchAshbyJobs } from '../.test-build/ashby.mjs';

test('JSON at the exact decoded byte cap preserves multibyte text', async () => {
  const json = JSON.stringify({text:'ë字'});
  assert.deepEqual(await readProviderJson(new Response(json),createProviderSignal(),Buffer.byteLength(json)),{text:'ë字'});
  assert.equal(PROVIDER_MAX_BYTES,5*1024*1024);
  assert.equal(PROVIDER_TIMEOUT_MS,15000);
});

test('declared and chunked oversized bodies are cancelled before buffering the full response', async () => {
  for (const declared of [true,false]) {
    let cancelled = false;
    const response = new Response(new ReadableStream({start(c) { c.enqueue(new Uint8Array(10)); },cancel() {cancelled=true;}}),
      declared ? {headers:{'content-length':'100'}} : {});
    await assert.rejects(readProviderJson(response,createProviderSignal(),4),{name:'ProviderResponseTooLarge'});
    assert.equal(cancelled,true);
  }
});

test('one deadline aborts a real local HTTP body stalled after headers', {timeout:5000}, async () => {
  const server = createServer((_req,res) => {res.writeHead(200);res.write('{');});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try {
    const signal = createProviderSignal(undefined,1000);
    const response = await fetch(`http://127.0.0.1:${server.address().port}`,{signal});
    await assert.rejects(readProviderJson(response,signal),error => ['TimeoutError','AbortError'].includes(error.name));
    assert.equal(signal.aborted,true);
  } finally {server.closeAllConnections();await new Promise(resolve => server.close(resolve));}
});

test('caller abort propagates to the composed deadline signal', async () => {
  const controller = new AbortController();const signal = createProviderSignal(controller.signal);
  controller.abort();
  await assert.rejects(readProviderJson(new Response('{}'),signal),{name:'AbortError'});
});

for (const [name,run] of [['greenhouse',fetchGreenhouseJobs],['lever',fetchLeverJobs],['ashby',fetchAshbyJobs]]) {
  test(`${name}: cap failures and caller abort return no jobs with safe outcomes`, async () => {
    for (const mode of ['response_too_large','aborted']) {
      const events=[]; const controller=new AbortController();
      const info=mock.method(console,'info',event => events.push(event));
      const stub=mock.method(globalThis,'fetch',async (_url,{signal}) => {
        if (mode==='response_too_large') return new Response('x',{headers:{'content-length':String(PROVIDER_MAX_BYTES+1)}});
        const response = new Response(new ReadableStream({start(c) {c.enqueue(new TextEncoder().encode('{'));}}));
        setTimeout(() => controller.abort(),0);
        assert.notEqual(signal,controller.signal);
        return response;
      });
      try {
        assert.deepEqual(await run('fixture',controller.signal),[]);
        assert.deepEqual(events,[{event:'job_source_result',provider:name,outcome:mode}]);
      } finally {info.mock.restore();stub.mock.restore();}
    }
  });
}
