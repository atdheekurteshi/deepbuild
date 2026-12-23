import {test} from 'node:test';
import assert from 'node:assert/strict';
import {persistRefreshedMatches} from '../.test-build/persistRefreshedMatches.mjs';
import {restoreSavedMatches} from '../.test-build/restoreSavedMatches.mjs';
import {ranked,match} from './fixtures/ranked-listing.mjs';
import {storage} from './fixtures/refresh-preserve-store.mjs';
const fresh=(id='job',score=90)=>ranked(id,score,{matchData:match(id,score,{status:'new',notes:undefined,curationStatus:'approved',createdAt:'2026-11-12T08:00:00Z'})});
// Remove undefined values as real JSON/normalization does.
const clean=x=>JSON.parse(JSON.stringify(x));
test('refresh keeps all saved statuses, dates, notes, manual scores and review decisions while ranking updates',async()=>{
 for(const status of ['new','saved','applied','follow_up_needed','interview_scheduled','rejected','offer','archived','dismissed','skipped']){
 const db=storage(),saved=match('job',25,{status,appliedAt:'2026-11-01',followUpDate:'2026-11-16',interviewDate:'2026-11-18',notes:'Owner note',outcome:'Awaiting',manualScore:40,cvVersionUsed:'v2',coverLetterUsed:'draft',adminNote:'Reviewed',curationStatus:'rejected',createdAt:'2026-11-01'});db.docs.set('matches/owner_job',saved);
 const input=clean([fresh()]),before=JSON.stringify(input);const result=await persistRefreshedMatches(db,'owner',input);assert.equal(result[0].matchData.score,90);for(const k of ['status','appliedAt','followUpDate','interviewDate','notes','outcome','manualScore','cvVersionUsed','coverLetterUsed','adminNote','curationStatus'])assert.equal(result[0].matchData[k],saved[k]);assert.equal(JSON.stringify(input),before);
 }
});
test('all forty displayed rows persist and restore with identical IDs/statuses and no invented listings',async()=>{
 const db=storage(),result=await persistRefreshedMatches(db,'owner',clean(Array.from({length:40},(_,i)=>fresh(String(i),i))));assert.equal(db.docs.size,80);
 const restored=await restoreSavedMatches('owner',result.map(r=>db.docs.get(`matches/owner_${r.id}`)),async ids=>ids.map(id=>db.docs.get(`jobs/${id}`)));assert.equal(restored.warning,null);assert.deepEqual(restored.matches.map(r=>[r.id,r.matchData.status]),result.map(r=>[r.id,r.matchData.status]));
});
test('legacy nullable optional dates restore and refresh without changing original saved bytes on read',async()=>{
 const db=storage(),saved=match('job',25,{appliedAt:null,followUpDate:null,notes:null});const before=JSON.stringify(saved);db.docs.set('matches/owner_job',saved);const out=await persistRefreshedMatches(db,'owner',clean([fresh()]));assert.equal(out[0].matchData.appliedAt,undefined);assert.equal(JSON.stringify(saved),before);
 const restored=await restoreSavedMatches('owner',[saved],async()=>[out[0]]);assert.equal(restored.matches.length,1);assert.equal(restored.warning,null);assert.equal(JSON.stringify(saved),before);
});
test('malformed or foreign saved records abort every listing/match write',async()=>{
 for(const saved of [match('job',140),match('job',30,{userId:'foreign'}),match('different'),{status:'applied'}]){const db=storage();db.docs.set('matches/owner_job',saved);const before=JSON.stringify([...db.docs]);await assert.rejects(persistRefreshedMatches(db,'owner',clean([fresh(),fresh('other')])));assert.equal(JSON.stringify([...db.docs]),before);}
});
test('transaction retry sees a concurrent owner edit and returns that committed status',async()=>{
 const db=storage();db.docs.set('matches/owner_job',match('job',25,{status:'saved'}));db.retry=docs=>docs.set('matches/owner_job',match('job',25,{status:'applied',notes:'Changed during refresh'}));const out=await persistRefreshedMatches(db,'owner',clean([fresh()]));assert.equal(out[0].matchData.status,'applied');assert.equal(out[0].matchData.notes,'Changed during refresh');assert.equal(db.docs.get('matches/owner_job').status,'applied');
});
test('commit failure preserves storage; explicit retry and later reload recover',async()=>{
 const db=storage();db.docs.set('matches/owner_job',match('job',25,{status:'applied'}));const before=JSON.stringify([...db.docs]);db.fail=true;await assert.rejects(persistRefreshedMatches(db,'owner',clean([fresh()])));assert.equal(JSON.stringify([...db.docs]),before);db.fail=false;const out=await persistRefreshedMatches(db,'owner',clean([fresh()]));const restored=await restoreSavedMatches('owner',[db.docs.get('matches/owner_job')],async()=>[db.docs.get('jobs/job')]);assert.equal(restored.matches[0].matchData.status,'applied');assert.equal(out[0].matchData.score,90);
});
test('empty refresh does not delete older saved records; removed-from-search applications remain stored',async()=>{
 const db=storage();db.docs.set('matches/owner_old',match('old'));const before=JSON.stringify([...db.docs]);assert.deepEqual(await persistRefreshedMatches(db,'owner',[]),[]);assert.equal(JSON.stringify([...db.docs]),before);await persistRefreshedMatches(db,'owner',clean([fresh()]));assert.ok(db.docs.has('matches/owner_old'));
});
test('invalid identities, duplicate rows and excessive result count cannot write',async()=>{
 for(const input of [[fresh('bad/path')],[fresh(),fresh()],Array.from({length:41},(_,i)=>fresh(String(i)))]){const db=storage();await assert.rejects(persistRefreshedMatches(db,'owner',clean(input)));assert.equal(db.docs.size,0);}
});
