import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {refreshLimits,firestoreRefreshReservation,requireRefreshBudget} from '../.test-build/refreshBudget.mjs';
import {requireRefreshOwner} from '../.test-build/refreshAuth.mjs';
// Shared transaction adapter: serializes commits, stages writes, and survives new reservation closures.
function storage(){const docs=new Map();let queue=Promise.resolve(),commits=0;const read=ref=>({exists:docs.has(ref),data:()=>docs.get(ref)});return {docs,get commits(){return commits;},getAll:async(...refs)=>refs.map(read),collection:n=>({doc:id=>`${n}/${id}`}),runTransaction(fn){const task=queue.then(async()=>{const staged=new Map();const result=await fn({getAll:async(...refs)=>refs.map(read),set:(ref,value)=>staged.set(ref,value)});for(const [k,v]of staged)docs.set(k,v);if(staged.size)commits++;return result;});queue=task.catch(()=>{});return task;}};}
const env={JOB_REFRESH_ENABLED:'true',JOB_REFRESH_USER_DAILY_LIMIT:'2',JOB_REFRESH_GLOBAL_DAILY_LIMIT:'3'};
test('provider access defaults off and requires explicit bounded integer limits',()=>{
 assert.equal(refreshLimits({}),null);assert.deepEqual(refreshLimits(env),{user:2,global:3});
 for(const bad of ['','0','-1','1.5','NaN','Infinity','1001',' 2','2x'])assert.equal(refreshLimits({...env,JOB_REFRESH_GLOBAL_DAILY_LIMIT:bad}),null);
 assert.equal(refreshLimits({...env,JOB_REFRESH_USER_DAILY_LIMIT:'21'}),null);assert.equal(refreshLimits({...env,JOB_REFRESH_ENABLED:'TRUE'}),null);
});
test('concurrent reservations across closures share atomic user/global caps and failure attempts stay consumed',async()=>{
 const db=storage(),now=()=>new Date('2026-11-12T12:00:00Z');
 const a=firestoreRefreshReservation(db,now),b=firestoreRefreshReservation(db,now);
 const result=await Promise.all(Array.from({length:20},(_,i)=>(i%2?a:b)('owner',{user:2,global:3})));
 assert.equal(result.filter(Boolean).length,2);assert.equal(await a('another',{user:2,global:3}),true);assert.equal(await b('third',{user:2,global:3}),false);assert.equal([...db.docs].filter(([key])=>key.includes('_global_')).reduce((sum,[,v])=>sum+v.attempts,0),3);
 assert.equal(await firestoreRefreshReservation(db,now)('owner',{user:2,global:3}),false);
 for(const key of db.docs.keys())assert.doesNotMatch(key,/owner|another/);
});
test('UTC day rollover creates fresh reservations without resetting or deleting previous counts',async()=>{
 const db=storage();let date='2026-11-12T23:59:59Z';const reserve=firestoreRefreshReservation(db,()=>new Date(date));
 assert.equal(await reserve('owner',{user:1,global:1}),true);assert.equal(await reserve('owner',{user:1,global:1}),false);
 const before=JSON.stringify([...db.docs]);date='2026-11-13T00:00:00Z';assert.equal(await reserve('owner',{user:1,global:1}),true);assert.equal(db.docs.size,4);assert.equal(JSON.stringify([...db.docs].slice(0,2)),before);
});
test('corrupt usage rejects without partial writes and denied global cap does not consume user budget',async()=>{
 const db=storage(),reserve=firestoreRefreshReservation(db,()=>new Date('2026-11-12T10:00:00Z'));
 db.docs.set('jobRefreshUsage/2026-11-12_global_0',{day:'wrong',attempts:-1});const before=JSON.stringify([...db.docs]);await assert.rejects(reserve('owner',{user:2,global:3}));assert.equal(JSON.stringify([...db.docs]),before);assert.equal(db.commits,0);
 db.docs.set('jobRefreshUsage/2026-11-12_global_0',{day:'2026-11-12',attempts:3});assert.equal(await reserve('owner',{user:2,global:3}),false);assert.equal(db.docs.size,1);
});
test('the daily total stays exact when it is spread over several counters',async()=>{
 for(const global of [1,7,20,53,100]){
  const db=storage(),reserve=firestoreRefreshReservation(db,()=>new Date('2026-11-12T10:00:00Z'));
  const results=await Promise.all(Array.from({length:global+30},(_,i)=>reserve(`person-${i}`,{user:5,global})));
  assert.equal(results.filter(Boolean).length,global);
  assert.equal(await reserve('late',{user:5,global}),false);
 }
});
test('requests that arrive together are saved together, and one unreadable record affects only its owner',async()=>{
 const db=storage(),reserve=firestoreRefreshReservation(db,()=>new Date('2026-11-12T10:00:00Z')),limits={user:5,global:1000};
 await reserve('broken',limits);
 for(const [key,v] of db.docs)if(key.includes('_user_'))db.docs.set(key,{...v,attempts:'x'});
 const before=db.commits,answers=await Promise.allSettled(['first','broken',...Array.from({length:40},(_,i)=>`p${i}`)].map(uid=>reserve(uid,limits)));
 assert.equal(answers.filter(a=>a.status==='rejected').length,1);assert.equal(answers[1].status,'rejected');
 assert.ok(answers.every((a,i)=>i===1||a.value===true));assert.ok(db.commits-before<=4);
});
async function fixture(run){let mode='off',calls=0,reservations=0;const db=storage(),app=express();app.use(express.json());
 const middleware=requireRefreshBudget({limits:()=>mode==='off'?null:{user:1,global:2},reserve:async(uid,limits)=>{reservations++;if(mode==='failure')throw Error('database secret');return firestoreRefreshReservation(db,()=>new Date('2026-11-12T10:00:00Z'))(uid,limits);}});
 app.post('/refresh',requireRefreshOwner(async t=>{if(t!=='valid')throw Error('bad');return {uid:'owner'};}),middleware,(_q,r)=>{calls++;if(mode==='provider-failure')return r.status(502).json({error:'failed'});r.json({title:'Recovered role'});});
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const request=(token='valid')=>fetch(`http://127.0.0.1:${server.address().port}/refresh`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({profile:{userId:'owner'}})});
 try{await run(request,m=>mode=m,()=>({calls,reservations}));}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
}
test('default-off and failed reservations produce503 with no downstream provider/storage work',()=>fixture(async(request,set,counts)=>{
 let r=await request();assert.equal(r.status,503);assert.equal(counts().reservations,0);set('failure');r=await request();assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/database secret/);assert.equal(counts().calls,0);
}));
test('auth denial cannot reserve; unavailable-to-explicit-retry succeeds then quota429 stops work',()=>fixture(async(request,set,counts)=>{
 assert.equal((await request('bad')).status,401);assert.equal(counts().reservations,0);assert.equal((await request()).status,503);set('ready');assert.equal((await request()).status,200);assert.equal((await request()).status,429);assert.equal(counts().calls,1);
}));
test('provider failure consumes attempt so retry cannot evade caps',()=>fixture(async(request,set,counts)=>{
 set('provider-failure');assert.equal((await request()).status,502);set('ready');assert.equal((await request()).status,429);assert.equal(counts().calls,1);
}));
test('production wiring guards handler and AI discovery independently; startup cannot seed',()=>{
 const s=readFileSync(new URL('../server.ts',import.meta.url),'utf8');assert.match(s,/requireRefreshBudget\(\{[\s\S]*?limits:\(\)=>refreshLimits\(process.env\)/);assert.match(s,/JOB_SEARCH_AI_ENABLED==='true' && combinedJobs.length < 5/);assert.doesNotMatch(s,/getCompanySources\(\).catch/);
});
