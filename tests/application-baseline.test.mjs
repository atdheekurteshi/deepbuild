import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applicationBaseline,commitApplicationEdit} from '../.test-build/applicationEdits.mjs';
import {match} from './fixtures/ranked-listing.mjs';
const params=(record,details={notes:'My draft'})=>({userId:'owner',jobId:'job',details,baseline:applicationBaseline(record),isCurrent:()=>true});
test('each changed application field conflicts before transaction update and leaves retained draft intact',async()=>{
 for(const [field,value] of Object.entries({status:'interview_scheduled',appliedAt:'2026-11-14',followUpDate:'2026-11-19',interviewDate:'2026-11-20',notes:'Other edit',outcome:'Other outcome',cvVersionUsed:'Real V2',coverLetterUsed:'Real letter'})){const before=match('job'),draft={notes:'My draft'},args=params(before,draft);let writes=0;await assert.rejects(commitApplicationEdit({...args,transact:async make=>{const patch=make({...before,[field]:value});writes++;return patch;}}),/application changed/);assert.equal(writes,0);assert.equal(draft.notes,'My draft');}
});
test('ranking/review updates do not conflict or get overwritten by exact application baseline',async()=>{
 const before=match('job'),current={...before,score:99,curationStatus:'rejected',manualScore:2};const saved=await commitApplicationEdit({...params(before),transact:async make=>make(current)});assert.equal(saved.notes,'My draft');for(const key of ['score','curationStatus','manualScore','userId'])assert.equal(Object.hasOwn(saved,key),false);
});
test('captured baseline cannot be mutated while transaction waits and retries recheck current data',async()=>{
 const before=match('job'),args=params(before);let resume;const pending=commitApplicationEdit({...args,transact:make=>new Promise(resolve=>resume=()=>resolve(make(before)))});args.baseline.notes='mutated';resume();assert.equal((await pending).notes,'My draft');let writes=0;await assert.rejects(commitApplicationEdit({...params(before),transact:async make=>{make(before);const patch=make({...before,notes:'Changed on transaction retry'});writes++;return patch;}}),/application changed/);assert.equal(writes,0);
});
test('closing/reopening with latest baseline permits explicit edit while incomplete baseline rejects',async()=>{
 const latest=match('job',80,{notes:'Latest',appliedAt:'2026-11-14'});const patch=await commitApplicationEdit({...params(latest),transact:async make=>make(latest)});assert.equal(patch.notes,'My draft');await assert.rejects(commitApplicationEdit({...params(latest),baseline:{notes:'Latest'},transact:async make=>make(latest)}),/application changed/);
});
test('unknown/null optional legacy fields normalize empty without inventing date or CV version',()=>{
 const baseline=applicationBaseline({status:'saved',notes:null,appliedAt:undefined});assert.equal(baseline.notes,'');assert.equal(baseline.appliedAt,'');assert.equal(baseline.cvVersionUsed,'');assert.equal(Object.hasOwn(baseline,'score'),false);
});
test('account change before transaction retry and after acknowledgement stays rejected',async()=>{
 const before=match('job');let active=true,writes=0;await assert.rejects(commitApplicationEdit({...params(before),isCurrent:()=>active,transact:async make=>{active=false;const patch=make(before);writes++;return patch;}}),/switched accounts/);assert.equal(writes,0);active=true;await assert.rejects(commitApplicationEdit({...params(before),isCurrent:()=>active,transact:async make=>{const patch=make(before);writes++;active=false;return patch;}}),/switched accounts/);assert.equal(writes,1);
});
