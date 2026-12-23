import {test} from 'node:test';import assert from 'node:assert/strict';
import {createArtifactOperation,ARTIFACT_ERROR,ARTIFACT_TIMEOUT,ARTIFACT_DEADLINE_MS} from '../.test-build/artifactOperation.mjs';
const deferred=()=>{let resolve;return {promise:new Promise(r=>resolve=r),resolve:v=>resolve(v)}};
const response=v=>({ok:true,json:async()=>v});
test('failure retains output, explicit retry publishes once and finishes each current request',async()=>{const op=createArtifactOperation();let data='saved',error='',done=0,calls=0;const run=request=>op.run(request,()=>true,v=>data=v,m=>error=m,()=>done++);await run(async()=>{calls++;throw Error('private credential');});assert.equal(data,'saved');assert.equal(error,ARTIFACT_ERROR);assert.equal(calls,1);await run(async()=>{calls++;return response({text:'draft'});});assert.deepEqual(data,{text:'draft'});assert.equal(calls,2);assert.equal(done,2);});
test('cancel before response suppresses data/error/finalizer even if transport ignores abort',async()=>{const op=createArtifactOperation(),wait=deferred();let count=0,signal;const task=op.run(s=>{signal=s;return wait.promise;},()=>true,()=>count++,()=>count++,()=>count++);op.cancel();assert.equal(signal.aborted,true);wait.resolve(response({text:'late'}));await task;assert.equal(count,0);});
test('cancel during JSON decoding suppresses late publication',async()=>{const op=createArtifactOperation(),wait=deferred();let started=false,count=0;const task=op.run(async()=>({ok:true,json:()=>{started=true;return wait.promise;}}),()=>true,()=>count++,()=>count++,()=>count++);await Promise.resolve();assert.equal(started,true);op.cancel();wait.resolve({text:'late'});await task;assert.equal(count,0);});
test('new attempt owns publication and finalizer; old request is aborted',async()=>{const op=createArtifactOperation(),wait=deferred();let data,done=0,signal;const first=op.run(s=>{signal=s;return wait.promise;},()=>true,v=>data=v,()=>assert.fail(),()=>done++);await op.run(async()=>response({text:'new'}),()=>true,v=>data=v,()=>assert.fail(),()=>done++);assert.equal(signal.aborted,true);wait.resolve(response({text:'old'}));await first;assert.deepEqual(data,{text:'new'});assert.equal(done,1);});
test('account change suppresses response and decode completion',async()=>{for(const phase of ['response','json']){const op=createArtifactOperation(),wait=deferred();let current=true,count=0;const task=op.run(async()=>phase==='response'?wait.promise:{ok:true,json:()=>wait.promise},()=>current,()=>count++,()=>count++,()=>count++);await Promise.resolve();current=false;wait.resolve(phase==='response'?response({text:'old'}):{text:'old'});await task;assert.equal(count,0);}});
test('non-success status, broken JSON, empty/null/array payload show safe retry error',async()=>{for(const r of [{ok:false,json:()=>assert.fail()},{ok:true,json:async()=>{throw Error('private');}},...['',null,[],{}].map(response)]){let error='',done=0;await createArtifactOperation().run(async()=>r,()=>true,()=>assert.fail(),m=>error=m,()=>done++);assert.equal(error,ARTIFACT_ERROR);assert.equal(done,1);}});
test('stalled transport and stalled decoding reach one deadline, abort and allow explicit retry',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 for(const phase of ['request','json']){const op=createArtifactOperation(),wait=deferred(),events=[];let signal;
  const pending=op.run(s=>{signal=s;return phase==='request'?wait.promise:Promise.resolve({ok:true,json:()=>wait.promise});},()=>true,v=>events.push(v),m=>events.push(m),()=>events.push('finished'));
  await Promise.resolve();t.mock.timers.tick(ARTIFACT_DEADLINE_MS-1);await Promise.resolve();assert.deepEqual(events,[]);
  t.mock.timers.tick(1);await pending;assert.equal(signal.aborted,true);assert.deepEqual(events,[ARTIFACT_TIMEOUT,'finished']);
  await op.run(async()=>response({text:'Retry result'}),()=>true,v=>events.push(v),()=>assert.fail(),()=>events.push('retried'));
  wait.resolve(phase==='request'?response({text:'Late'}):{text:'Late'});await Promise.resolve();assert.deepEqual(events,[ARTIFACT_TIMEOUT,'finished',{text:'Retry result'},'retried']);
 }
});
test('cancel and supersede settle even when transport ignores abort; old deadline cannot affect retry',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const op=createArtifactOperation(),events=[];
 const first=op.run(()=>new Promise(()=>{}),()=>true,()=>assert.fail(),()=>assert.fail(),()=>assert.fail());op.cancel();await first;
 const second=op.run(()=>new Promise(()=>{}),()=>true,()=>assert.fail(),()=>assert.fail(),()=>assert.fail());
 await op.run(async()=>response({text:'Current'}),()=>true,v=>events.push(v),()=>assert.fail(),()=>events.push('done'));await second;
 t.mock.timers.tick(ARTIFACT_DEADLINE_MS);await Promise.resolve();assert.deepEqual(events,[{text:'Current'},'done']);
});
test('already stale account starts no request and a timed-out stale account publishes nothing',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const op=createArtifactOperation();let calls=0,current=false;
 await op.run(async()=>{calls++;return response({text:'bad'});},()=>current,()=>assert.fail(),()=>assert.fail(),()=>assert.fail());assert.equal(calls,0);
 current=true;const pending=op.run(()=>{calls++;return new Promise(()=>{});},()=>current,()=>assert.fail(),()=>assert.fail(),()=>assert.fail());current=false;t.mock.timers.tick(ARTIFACT_DEADLINE_MS);await pending;assert.equal(calls,1);
});
