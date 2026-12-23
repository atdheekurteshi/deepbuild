import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {validateRankedResults,validApplyUrl} from '../.test-build/rankedResults.mjs';
import {readJobRefresh} from '../.test-build/readJobRefresh.mjs';
import {restoreSavedMatches} from '../.test-build/restoreSavedMatches.mjs';
import {scoreJobMatch} from '../.test-build/matchingEngine.mjs';
import {listing,match,ranked} from './fixtures/ranked-listing.mjs';
test('serialized ranked results are verified, owner-bound and sorted without mutating input',async()=>{
 const input=[ranked('b',20),ranked('a',90)];const before=JSON.stringify(input);
 const result=await readJobRefresh(Response.json(input),{userId:'owner'});assert.deepEqual(result.matches.map(j=>j.id),['a','b']);assert.equal(JSON.stringify(input),before);
});
test('malformed items reject the entire refresh before existing results are replaced',async()=>{
 const bad=[null,{},ranked('b',101),ranked('b',null),ranked('b',70,{applyUrl:'javascript:alert(1)'}),ranked('b',70,{title:{bad:true}}),ranked('b',70,{matchData:{...match('different'),score:70}}),ranked('b',70,{matchData:match('b',70,{reasons:[{}]})}),ranked('b',70,{matchData:match('b',70,{breakdown:{skills:Infinity}})}),ranked('b',70,{matchData:match('b',70,{status:'invented'})})];
 for(const item of bad){let current=[ranked('saved',40)];await assert.rejects(async()=>{current=(await readJobRefresh(Response.json([ranked(),item]),{userId:'owner'})).matches;});assert.equal(current[0].id,'saved');}
});
test('duplicate IDs and foreign account metadata cannot enter a refresh',()=>{
 assert.throws(()=>validateRankedResults([ranked(),ranked()], 'owner'));
 assert.throws(()=>validateRankedResults([ranked('x',70,{matchData:match('x',70,{userId:'foreign'})})], 'owner'));
});
test('actual matching engine output keeps a genuine zero score and direct apply identity',()=>{
 const p={userId:'owner',skills:['TypeScript'],languages:['English'],seniority:'mid',targetCountry:'Austria',experience:[]};
 const a=listing('good',{description:'TypeScript. English working language. German optional.'});const b=listing('reject',{description:'German is required.'});
 const results=validateRankedResults([a,b].map(j=>({...j,matchData:scoreJobMatch(p,j)})),'owner');assert.equal(results.find(j=>j.id==='reject').matchData.score,0);assert.equal(results.find(j=>j.id==='good').applyUrl,a.applyUrl);
});
test('saved restore omits unsafe/invalid/ambiguous records and preserves all original saved bytes',async()=>{
 const saved=[match('good'),match('unsafe'),match('dup'),match('dup',80),match('bad',150)];const original=JSON.stringify(saved);
 const result=await restoreSavedMatches('owner',saved,async ids=>ids.map(id=>listing(id,id==='unsafe'?{applyUrl:'data:text/html,bad'}:{})));
 assert.deepEqual(result.matches.map(j=>j.id),['good']);assert.ok(result.warning);assert.equal(JSON.stringify(saved),original);
});
test('bad loader shape rejects, while duplicate listing documents are omitted with warning',async()=>{
 await assert.rejects(restoreSavedMatches('owner',[match('one')],async()=>({bad:true})));
 const result=await restoreSavedMatches('owner',[match('one')],async()=>[listing('one'),listing('one',{title:'Conflicting row'})]);assert.deepEqual(result.matches,[]);assert.ok(result.warning);
});
test('localhost malformed-response failure preserves saved result and explicit retry recovers',async()=>{
 let valid=false;const s=createServer((_req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(valid?[ranked('recovered')]:[ranked('bad',70,{applyUrl:'javascript:bad'})]));});s.listen(0,'127.0.0.1');await once(s,'listening');
 try{let current=[ranked('saved')];const url=`http://127.0.0.1:${s.address().port}`;await assert.rejects(async()=>{current=(await readJobRefresh(await fetch(url),{userId:'owner'})).matches;});assert.equal(current[0].id,'saved');valid=true;current=(await readJobRefresh(await fetch(url),{userId:'owner'})).matches;assert.equal(current[0].id,'recovered');}
 finally{s.closeAllConnections();await new Promise(r=>s.close(r));}
});
test('links, record sizes and score ties have explicit boundaries',()=>{
 for(const url of ['javascript:alert(1)','data:text/html,test','https://user:password@example.test/job','not-url','https://example.test/ job'])assert.equal(validApplyUrl(url),false);
 assert.equal(validApplyUrl('https://example.test/jobs/1'),true);
 assert.throws(()=>validateRankedResults([ranked('x',70,{description:'x'.repeat(100001)})]));assert.throws(()=>validateRankedResults(Array.from({length:501},(_,i)=>ranked(String(i)))));
 assert.deepEqual(validateRankedResults([ranked('b',0),ranked('a',0)]).map(j=>j.id),['a','b']);
});
