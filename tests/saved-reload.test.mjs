import assert from 'node:assert/strict';
import {test} from 'node:test';
import {restoreSavedMatches} from '../.test-build/restoreSavedMatches.mjs';
import {listing as job,match} from './fixtures/ranked-listing.mjs';

test('saved statuses, notes and score order survive a fresh JSON-backed reload',async()=>{
  const persisted=JSON.stringify([match('a',60),match('b',92,{status:'applied',appliedAt:'2026-11-11'})]);
  const original=JSON.parse(persisted);
  const result=await restoreSavedMatches('owner',original,async ids=>ids.map(job));
  assert.deepEqual(result.matches.map(j=>j.id),['b','a']);
  assert.equal(result.matches[0].matchData.status,'applied');
  assert.equal(result.matches[0].matchData.appliedAt,'2026-11-11');
  assert.equal(result.matches[1].matchData.notes,'Follow up Friday');
  assert.equal(JSON.stringify(original),persisted);assert.equal(result.warning,null);
});
test('first-time empty results stay empty without querying listings',async()=>{
  assert.deepEqual(await restoreSavedMatches('owner',[],async()=>assert.fail('no query expected')),{matches:[],warning:null});
});
test('deleted listings produce an honest partial result and preserve saved records',async()=>{
  const saved=[match('a'),match('deleted')];
  const result=await restoreSavedMatches('owner',saved,async()=>[job('a')]);
  assert.equal(result.matches.length,1);assert.match(result.warning,/Nothing was changed/);assert.equal(saved.length,2);
});
test('all missing listings never become invented jobs',async()=>{
  const result=await restoreSavedMatches('owner',[match('deleted')],async()=>[]);
  assert.deepEqual(result.matches,[]);assert.ok(result.warning);
});
test('read failure rejects instead of claiming an empty or successful restore',async()=>{
  await assert.rejects(()=>restoreSavedMatches('owner',[match('a')],async()=>{throw Error('offline');}),/offline/);
});
test('foreign-account and malformed matches are not queried or displayed',async()=>{
  let requested;
  const result=await restoreSavedMatches('owner',[match('a'),match('foreign',99,{userId:'other'}),match('',50),match('invalid',NaN)],async ids=>{requested=ids;return [job('a'),job('foreign')];});
  assert.deepEqual(requested,['a']);assert.deepEqual(result.matches.map(j=>j.id),['a']);assert.ok(result.warning);
});
test('listing queries respect the 30-id limit and reject a partial failed reload',async()=>{
  const saved=Array.from({length:35},(_,i)=>match(`job-${i}`,i));const sizes=[];
  const restored=await restoreSavedMatches('owner',saved,async ids=>{sizes.push(ids.length);return ids.map(job);});
  assert.deepEqual(sizes,[30,5]);assert.equal(restored.matches.length,35);
  let calls=0;
  await assert.rejects(()=>restoreSavedMatches('owner',saved,async ids=>{if(++calls===2)throw Error('read failed');return ids.map(job);}),/read failed/);
});

test('ranked fixture matches retain saved status through serialization and restoration',async()=>{
  const {scoreJobMatch}=await import('../.test-build/matchingEngine.mjs');
  const listing={...job('role-1'),company:'Fixture',title:'Developer',description:'English working language',location:'Vienna',country:'Austria',requirements:[],datePosted:'2026-11-11',applyUrl:'https://example.test/apply'};
  const profile={userId:'owner',skills:['React'],languages:['English'],seniority:'mid',targetCountry:'Austria',experience:[]};
  const ranked=scoreJobMatch(profile,listing);
  const saved=JSON.parse(JSON.stringify([{...ranked,status:'saved',notes:'Ask about remote work'}]));
  const result=await restoreSavedMatches('owner',saved,async()=>[listing]);
  assert.equal(result.matches[0].matchData.score,ranked.score);
  assert.equal(result.matches[0].matchData.status,'saved');
  assert.equal(result.matches[0].matchData.notes,'Ask about remote work');
});
