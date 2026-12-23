import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {requireRefreshOwner} from '../.test-build/server/refreshAuth.mjs';
import {refreshRequest} from '../.test-build/src/lib/refreshRequest.mjs';
async function fixture(run){
 let verifications=0,storage=0,providers=0;const app=express();app.use(express.json());
 app.post('/refresh',requireRefreshOwner(async token=>{verifications++;if(token==='valid')return{uid:'owner'};if(token==='invalid-uid')return{uid:'bad/path'};throw Error('expired/revoked/disabled/unavailable secret');}), (req,res)=>{storage++;providers++;res.json({userId:req.body.userId,profile:req.body.profile});});
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const send=(body,authorization)=>fetch(`http://127.0.0.1:${server.address().port}/refresh`,{method:'POST',headers:{'Content-Type':'application/json',...(authorization?{Authorization:authorization}:{})},body:JSON.stringify(body)});
 try{await run(send,()=>({verifications,storage,providers}));}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
}
test('missing/malformed/oversized bearer credentials stop before verification, storage or providers',()=>fixture(async(send,counts)=>{
 for(const auth of [undefined,'Basic valid','Bearer','Bearer valid extra','Bearer '+ 'x'.repeat(8193)]){const r=await send({userId:'owner',profile:{}},auth);assert.equal(r.status,401);}
 assert.deepEqual(counts(),{verifications:0,storage:0,providers:0});
}));
test('expired/revoked/disabled/failed verifier never falls back to guest or leaks verifier details',()=>fixture(async(send,counts)=>{
 for(const token of ['expired','revoked','disabled','unavailable','invalid-uid']){const r=await send({profile:{}},'Bearer '+token);assert.equal(r.status,401);assert.doesNotMatch(await r.text(),/secret|bad\/path/);}
 assert.equal(counts().storage,0);assert.equal(counts().providers,0);
}));
test('verified owner cannot read or write another account via body or nested profile',()=>fixture(async(send,counts)=>{
 for(const body of [{userId:'foreign',profile:{userId:'owner'}},{userId:'owner',profile:{userId:'foreign'}},{userId:'guest',profile:{}}])assert.equal((await send(body,'Bearer valid')).status,403);
 assert.equal(counts().storage,0);assert.equal(counts().providers,0);
}));
test('valid token supplies canonical ownership and preserves candidate inputs',()=>fixture(async(send,counts)=>{
 for(const body of [{profile:{skills:['TypeScript']}},{userId:'owner',profile:{userId:'owner',skills:['TypeScript']}}]){const r=await send(body,'Bearer valid');assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.deepEqual(await r.json(),{userId:'owner',profile:{userId:'owner',skills:['TypeScript']}});}
 assert.equal(counts().storage,2);
}));
test('bad bodies reject before downstream side effects even with verified token',()=>fixture(async(send,counts)=>{
 for(const body of [null,[],{}, {profile:[]},{profile:'invalid'}])assert.equal((await send(body,'Bearer valid')).status,400);
 assert.equal(counts().storage,0);
}));
test('production client request reaches actual guard; explicit retry after rejection succeeds',()=>fixture(async(send,counts)=>{
 let valid=false;const session={uid:'owner',getIdToken:async()=>valid?'valid':'expired'};
 const request=await refreshRequest(session,{userId:'owner',privacySettings:{cvProcessingConsent:true,gdprAcceptedAt:'2026-11-13T00:00:00Z'}},()=>true);let r=await send(JSON.parse(request.body),request.headers.Authorization);assert.equal(r.status,401);assert.equal(counts().storage,0);
 valid=true;const retry=await refreshRequest(session,{userId:'owner',privacySettings:{cvProcessingConsent:true,gdprAcceptedAt:'2026-11-13T00:00:00Z'}},()=>true);r=await send(JSON.parse(retry.body),retry.headers.Authorization);assert.equal(r.status,200);assert.equal(counts().storage,1);
}));
test('client rejects fake guests, failed SDK reads and stale accounts before network',async()=>{
 await assert.rejects(refreshRequest({uid:'guest-user-fake'},{},()=>true),/Sign in with Google/);
 await assert.rejects(refreshRequest({uid:'owner',getIdToken:async()=>{throw Error('SDK secret');}},{privacySettings:{cvProcessingConsent:true,gdprAcceptedAt:'2026-11-13T00:00:00Z'}},()=>true),/Sign in again/);
 let release;const p=refreshRequest({uid:'owner',getIdToken:()=>new Promise(r=>release=r)},{privacySettings:{cvProcessingConsent:true,gdprAcceptedAt:'2026-11-13T00:00:00Z'}},()=>false);release('valid');await assert.rejects(p,/Account changed/);
});
test('server wires guard before refresh handler and enables SDK revocation checking',()=>{
 const s=readFileSync(new URL('../server.ts',import.meta.url),'utf8');assert.match(s,/app.post\("\/api\/fetch-live-jobs", requireRefreshOwner/);assert.match(s,/admin.auth\(adminApp\).verifyIdToken\(token,true\)/);
});
