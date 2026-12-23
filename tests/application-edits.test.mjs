import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applicationBaseline,commitApplicationEdit} from '../.test-build/applicationEdits.mjs';
import {match} from './fixtures/ranked-listing.mjs';
function fixture(record=match('job',90)){let current=record,writes=0,fail=false;return{get current(){return current;},get writes(){return writes;},set fail(v){fail=v;},transact:async make=>{const patch=make(current);if(fail)throw Error('Save failed');current={...current,...patch};writes++;return patch;}};}
const args=db=>({userId:'owner',jobId:'job',details:{notes:'Updated'},isCurrent:()=>true,now:()=>new Date('2026-11-12T09:00:00Z'),transact:db.transact});
test('application edits change only allowed fields and leave refreshed ranking/review/ownership intact',async()=>{
 const db=fixture(match('job',98,{curationStatus:'rejected',manualScore:25,adminNote:'Reviewed'}));const before={...db.current};const patch=await commitApplicationEdit({...args(db),details:{notes:'New note',followUpDate:'2026-11-20'}});assert.deepEqual(Object.keys(patch).sort(),['followUpDate','notes','updatedAt']);for(const key of ['score','breakdown','explanation','curationStatus','manualScore','adminNote','userId','jobId'])assert.deepEqual(db.current[key],before[key]);
});
test('mark applied saves status and details in one confirmed update, with one stable application date',async()=>{
 const db=fixture();await commitApplicationEdit({...args(db),details:{status:'applied',notes:'Applied today',appliedAt:'2026-11-12'}});assert.equal(db.writes,1);assert.equal(db.current.status,'applied');assert.equal(db.current.notes,'Applied today');await commitApplicationEdit({...args(db),details:{status:'applied'}});assert.equal(db.current.appliedAt,'2026-11-12');
});
test('first applied status sets a date while other status changes do not manufacture null dates',async()=>{
 const db=fixture();const patch=await commitApplicationEdit({...args(db),details:{status:'saved'}});assert.equal(Object.hasOwn(patch,'appliedAt'),false);await commitApplicationEdit({...args(db),details:{status:'applied'}});assert.equal(db.current.appliedAt,'2026-11-12T09:00:00.000Z');
});
test('failure retains original record and draft; explicit retry confirms one patch',async()=>{
 const db=fixture(),draft={notes:'Retained draft',status:'applied'},before=JSON.stringify(db.current);db.fail=true;await assert.rejects(commitApplicationEdit({...args(db),details:draft}));assert.equal(JSON.stringify(db.current),before);assert.equal(draft.notes,'Retained draft');db.fail=false;await commitApplicationEdit({...args(db),details:draft});assert.equal(db.current.notes,draft.notes);assert.equal(db.writes,1);
});
test('owner/job mismatch, absent record and malformed saved data cannot be replaced by stale UI snapshots',async()=>{
 for(const existing of [undefined,match('other'),match('job',30,{userId:'foreign'}),match('job',150)]){const db=fixture(existing===undefined?null:existing);await assert.rejects(commitApplicationEdit(args(db)));assert.equal(db.writes,0);}
});
test('unknown keys, bad dates, oversized text and invalid statuses reject before storage work',async()=>{
 for(const details of [{score:1},{userId:'foreign'},{curationStatus:'approved'},{notes:'x'.repeat(20001)},{status:'invented'},{appliedAt:'2026-02-30'},{followUpDate:'bad'},{}]){const db=fixture();await assert.rejects(commitApplicationEdit({...args(db),details}));assert.equal(db.writes,0);}
 const db=fixture();await commitApplicationEdit({...args(db),details:{followUpDate:'',notes:''}});assert.equal(db.current.followUpDate,'');
});
test('draft snapshots and latest transaction reads preserve a concurrent refreshed score',async()=>{
 let current=match('job',10);const draft={notes:'Original intent'};let resume;const task=commitApplicationEdit({...args(fixture()),details:draft,transact:make=>new Promise(r=>resume=()=>{current={...current,score:99};const patch=make(current);current={...current,...patch};r(patch);})});draft.notes='Changed after submit';resume();await task;assert.equal(current.score,99);assert.equal(current.notes,'Original intent');
});
test('account switch blocks prewrite work and suppresses stale completion after an in-flight write',async()=>{
 const db=fixture();await assert.rejects(commitApplicationEdit({...args(db),isCurrent:()=>false}),/Account changed/);assert.equal(db.writes,0);
 let active=true;await assert.rejects(commitApplicationEdit({...args(db),isCurrent:()=>active,transact:async make=>{const patch=await db.transact(make);active=false;return patch;}}),/Account changed/);assert.equal(db.current.notes,'Updated');assert.equal(db.current.userId,'owner');
});
test('production wiring uses transaction update, one applied patch and awaited dialog confirmation',()=>{
 const source=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');const section=source.slice(source.indexOf('const saveApplicationEdit'),source.indexOf('const handleParseCV'));assert.match(section,/tx.update\(ref,patch\)/);assert.doesNotMatch(section,/setDoc/);assert.match(source,/onUpdateDetails\(job.id,\{\.\.\.data,status:'applied'\},baseline\)/);assert.match(source,/save.run\(\(\)=>onSave\(\{\.\.\.data\},baseline.current\),onClose\)/);
});

test('editing notes preserves untouched legacy dates without sending them in the patch', async () => {
 const dates = {
  appliedAt:'2026-11-28T23:20:00-08:00',
  followUpDate:'2026-11-30T08:30:00+01:00',
  interviewDate:'2026-12-02T09:00:00+01:00',
 };
 const db = fixture(match('job', 90, {status:'applied',...dates}));
 const baseline = applicationBaseline(db.current);
 const patch = await commitApplicationEdit({...args(db),baseline,details:{...dates,notes:'Reviewed notes'}});
 assert.deepEqual(Object.keys(patch).sort(), ['notes','updatedAt']);
 assert.equal(db.current.notes, 'Reviewed notes');
 for (const [key,value] of Object.entries(dates)) assert.equal(db.current[key], value);
 assert.equal(db.writes, 1);

 const after = applicationBaseline(db.current);
 await assert.rejects(commitApplicationEdit({
  ...args(db),baseline:after,details:{followUpDate:'2026-02-30'},
 }), /valid application, interview or follow-up date/);
 assert.equal(db.writes, 1);
 await commitApplicationEdit({...args(db),baseline:after,details:{followUpDate:''}});
 assert.equal(db.current.followUpDate, '');
 assert.equal(db.writes, 2);
});
