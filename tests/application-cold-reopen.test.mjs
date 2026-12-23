// Actual application edit helper across fresh Node processes and a synthetic file store.
// No React, Firebase transaction, live account, network, browser or crash-durability claim.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {match} from './fixtures/ranked-listing.mjs';
const helper=pathToFileURL(join(process.cwd(),'.test-build/applicationEdits.mjs')).href;
const worker=`import {readFileSync,writeFileSync} from 'node:fs';
 const {commitApplicationEdit,applicationBaseline}=await import(process.env.APP_HELPER);
 const p=JSON.parse(process.env.APP_CASE),state=JSON.parse(readFileSync(p.file,'utf8'));
 let active=true,calls=0;
 try {
  if(p.action==='read'){console.log(JSON.stringify({record:state.record,baseline:applicationBaseline(state.record),writes:state.writes,calls}));}
  else {
   const patch=await commitApplicationEdit({userId:p.userId||'owner',jobId:'job',details:p.details,baseline:p.baseline,isCurrent:()=>active,now:()=>new Date('2026-11-20T12:00:00Z'),transact:async make=>{
    calls++;if(p.revoke)active=false;
    if(p.retryRecord){make(state.record);state.record={...state.record,...p.retryRecord};state.writes++;writeFileSync(p.file,JSON.stringify(state));if(p.revokeDuringRetry)active=false;}
    const patch=make(state.record);
    if(p.deny)throw Error('Synthetic denied transaction');
    state.record={...state.record,...patch};state.writes++;writeFileSync(p.file,JSON.stringify(state));
    if(p.lostAck)throw Error('Synthetic lost acknowledgement');
    return patch;
   }});console.log(JSON.stringify({ok:true,patch,calls}));
  }
 }catch {console.log(JSON.stringify({ok:false,calls}));}`;
function fixture(){const dir=mkdtempSync(join(tmpdir(),'deepbuild-cold-')),file=join(dir,'saved.json');writeFileSync(file,JSON.stringify({record:match('job',91,{curationStatus:'rejected',manualScore:7,adminNote:'Reviewed',cvVersionUsed:'My CV',notes:'Initial'}),writes:0}));return{run(input={action:'read'}){return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',worker],{env:{...process.env,APP_HELPER:helper,APP_CASE:JSON.stringify({file,...input})},encoding:'utf8'}));},raw:()=>readFileSync(file,'utf8'),close:()=>rmSync(dir,{recursive:true,force:true})};}
test('cold application save/reopen preserves exact fields, ranking and dates through status and details edits',()=>{
 const f=fixture();try{
  const initial=f.run();assert.equal(initial.writes,0);assert.equal(initial.calls,0);
  assert.equal(f.run({action:'save',details:{status:'applied',notes:'Sent application',followUpDate:'2026-11-25'},baseline:initial.baseline}).ok,true);
  const saved=f.run();assert.equal(saved.writes,1);assert.equal(saved.calls,0);assert.equal(saved.record.appliedAt,'2026-11-20T12:00:00.000Z');assert.equal(saved.record.followUpDate,'2026-11-25');assert.equal(saved.record.notes,'Sent application');
  assert.equal(f.run({action:'save',details:{status:'interview_scheduled',interviewDate:'2026-11-27',outcome:'Interview arranged',coverLetterUsed:'My letter'},baseline:saved.baseline}).ok,true);
  const reopened=f.run();assert.equal(reopened.writes,2);assert.equal(reopened.record.appliedAt,saved.record.appliedAt);assert.equal(reopened.record.interviewDate,'2026-11-27');assert.equal(reopened.record.outcome,'Interview arranged');assert.equal(reopened.record.coverLetterUsed,'My letter');
  for(const key of ['score','breakdown','curationStatus','manualScore','adminNote','userId','jobId','cvVersionUsed'])assert.deepEqual(reopened.record[key],initial.record[key]);
  const before=f.raw();assert.equal(f.run().calls,0);assert.equal(f.raw(),before);
 }finally{f.close();}
});
test('cold application recovery uses fresh baseline after conflict or lost acknowledgement without automatic replay',()=>{
 for(const lostAck of [false,true]){const f=fixture();try{
  const initial=f.run(),draft={notes:'Intended latest note',status:'applied'};
  const first=f.run({action:'save',details:draft,baseline:initial.baseline,lostAck,deny:!lostAck});assert.equal(first.ok,false);
  const observed=f.run();assert.equal(observed.calls,0);assert.equal(observed.writes,lostAck?1:0);assert.equal(observed.record.notes,lostAck?draft.notes:'Initial');
  if(!lostAck){assert.equal(f.run({action:'save',details:draft,baseline:observed.baseline}).ok,true);}
  const confirmed=f.run();assert.equal(confirmed.writes,1);assert.equal(confirmed.record.notes,draft.notes);
  const bytes=f.raw();for(const input of [{userId:'other'},{revoke:true},{details:{status:'unsupported'}}]){assert.equal(f.run({action:'save',details:{notes:'Forbidden overwrite'},baseline:confirmed.baseline,...input}).ok,false);assert.equal(f.raw(),bytes);}
  // Independent saved edit makes the old dialog baseline conflict in the next process.
  assert.equal(f.run({action:'save',details:{notes:'Another saved edit'},baseline:confirmed.baseline}).ok,true);
  const conflict=f.run({action:'save',details:{notes:'Reviewed final edit'},baseline:confirmed.baseline});assert.equal(conflict.ok,false);
  const latest=f.run();assert.equal(latest.writes,2);assert.equal(latest.record.notes,'Another saved edit');
  assert.equal(f.run({action:'save',details:{notes:'Reviewed final edit'},baseline:latest.baseline}).ok,true);
  const final=f.run();assert.equal(final.writes,3);assert.equal(final.record.notes,'Reviewed final edit');assert.equal(final.record.appliedAt,confirmed.record.appliedAt);
 }finally{f.close();}}
});


test('cold transaction callback replay preserves independently saved edit/ranking refresh and rechecks revoked account before caller commit',()=>{
 for(const scenario of ['edit','ranking','revoked']){const f=fixture();try{
  const before=f.run(),draft={notes:'Reviewed caller intent'},external=scenario==='edit'?{notes:'Independent saved note',score:99}:{score:99};const result=f.run({action:'save',details:draft,baseline:before.baseline,retryRecord:external,revokeDuringRetry:scenario==='revoked'});assert.equal(result.ok,scenario==='ranking');const reopened=f.run();assert.equal(reopened.record.score,99);assert.equal(reopened.writes,scenario==='ranking'?2:1);assert.equal(reopened.record.notes,scenario==='ranking'?draft.notes:scenario==='edit'?'Independent saved note':'Initial');for(const key of ['curationStatus','manualScore','adminNote','userId','jobId','cvVersionUsed'])assert.deepEqual(reopened.record[key],before.record[key]);
  if(scenario!=='ranking'){const bytes=f.raw();assert.equal(f.run({action:'save',details:draft,baseline:before.baseline,...(scenario==='revoked'?{userId:'other'}:{})}).ok,false);assert.equal(f.raw(),bytes);assert.equal(f.run({action:'save',details:draft,baseline:reopened.baseline}).ok,true);const final=f.run();assert.equal(final.writes,2);assert.equal(final.record.notes,draft.notes);assert.equal(final.record.score,99);}
 }finally{f.close();}}
});
