import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {ranked} from './fixtures/ranked-listing.mjs';
import {readJobRefresh} from '../.test-build/readJobRefresh.mjs';

test('successful arrays preserve jobs and fixed partial-source warning',async()=>{
  const jobs=[ranked()];
  const result=await readJobRefresh(new Response(JSON.stringify(jobs),{headers:{'X-Job-Source-Summary':JSON.stringify({coverage:'greenhouse_lever_ashby',status:'partial',attempted:2,successful:1,failed:1,skipped:0})}}));
  assert.deepEqual(result.matches,jobs);assert.match(result.warning,/may be missing/);
  assert.deepEqual(await readJobRefresh(new Response('[]')),{matches:[],warning:null});
});
test('invalid refreshes reject before callers can replace results',async()=>{
  for(const response of [new Response('<html>bad</html>',{status:502}),new Response('{bad'),new Response('{}'),new Response('null')]){
    let existing=[{jobId:'saved'}];
    await assert.rejects(async()=>{existing=(await readJobRefresh(response)).matches;},/Please try again/);
    assert.deepEqual(existing,[{jobId:'saved'}]);
  }
});
test('localhost HTTP failure and recovery do not expose raw server errors',{timeout:5000},async()=>{
  let fail=true;
  const server=createServer((_req,res)=>{res.statusCode=fail?503:200;res.end(fail?'secret-server-detail':'[]');});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const url=`http://127.0.0.1:${server.address().port}`;
    await assert.rejects(()=>fetch(url).then(readJobRefresh),error=>!error.message.includes('secret')&&/Please try again/.test(error.message));
    fail=false;assert.deepEqual(await fetch(url).then(readJobRefresh),{matches:[],warning:null});
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
test('production validates response before saving profile and replacing matches',()=>{
  const source=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
  const handler=source.slice(source.indexOf('const handleFetchJobs ='),source.indexOf('const handleApplyPreferences ='));
  const read=handler.indexOf('await readJobRefresh(response,'),save=handler.indexOf('await setDoc(');
  assert.ok(read>=0);
  assert.ok(save===-1||read<save);
  assert.ok(handler.indexOf('await readJobRefresh(response,')<handler.indexOf('setMatches(previous => keepTrackedResults(previous, realJobsAndMatches))'));
});
