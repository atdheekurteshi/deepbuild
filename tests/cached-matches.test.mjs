import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readCachedMatches} from '../.test-build/server/cachedMatches.mjs';
import {readJobRefresh} from '../.test-build/src/lib/readJobRefresh.mjs';
import {listing,match,ranked} from './fixtures/ranked-listing.mjs';
test('cached joins include every listing beyond30, in bounded batches with saved status and stable rank',async()=>{
 const saved=Array.from({length:65},(_,i)=>match(String(i),i,{status:i===64?'applied':'saved'})),calls=[];
 const out=await readCachedMatches('owner',saved,async ids=>{calls.push(ids);return ids.map(id=>listing(id));});assert.deepEqual(calls.map(x=>x.length),[30,30,5]);assert.equal(out.matches.length,65);assert.equal(out.matches[0].id,'64');assert.equal(out.matches[0].matchData.status,'applied');assert.equal(out.warning,null);
});
test('maximum supported collection is complete; oversize cache rejects before any listing work',async()=>{
 const out=await readCachedMatches('owner',Array.from({length:500},(_,i)=>match(String(i))),async ids=>ids.map(id=>listing(id)));assert.equal(out.matches.length,500);let calls=0;await assert.rejects(readCachedMatches('owner',Array.from({length:501},(_,i)=>match(String(i))),async()=>{calls++;return [];}));assert.equal(calls,0);
});
test('missing/unsafe listings return validated partial cache and a fixed warning without changing saved bytes',async()=>{
 const saved=[match('good'),match('missing'),match('unsafe')],before=JSON.stringify(saved);const out=await readCachedMatches('owner',saved,async()=>[listing('good'),listing('unsafe',{applyUrl:'javascript:bad'})]);assert.deepEqual(out.matches.map(m=>m.id),['good']);assert.ok(out.warning);assert.equal(JSON.stringify(saved),before);
 const response=await readJobRefresh(Response.json(out.matches,{headers:{'X-Job-Saved-Results':'partial'}}),{userId:'owner'});assert.match(response.warning,/saved results/);
});
test('second-batch read failure does not become partial success or erase the previous visible result',async()=>{
 const saved=Array.from({length:40},(_,i)=>match(String(i)));let calls=0,current=[ranked('previous')];await assert.rejects(async()=>{current=(await readCachedMatches('owner',saved,async ids=>{if(++calls===2)throw Error('Read failed');return ids.map(id=>listing(id));})).matches;});assert.equal(current[0].id,'previous');assert.equal(calls,2);
 const retried=await readCachedMatches('owner',saved,async ids=>ids.map(id=>listing(id)));assert.equal(retried.matches.length,40);
});
test('foreign/duplicate/malformed matches and duplicate listing records never become cache results',async()=>{
 const saved=[match('good'),match('dup'),match('dup'),match('foreign',30,{userId:'other'}),{}];const requests=[];const out=await readCachedMatches('owner',saved,async ids=>{requests.push(...ids);return [listing('good'),listing('good')];});assert.deepEqual(requests,['good']);assert.deepEqual(out.matches,[]);assert.ok(out.warning);
});
test('empty cache performs no listing query; malformed collection/loader shapes reject',async()=>{
 assert.deepEqual(await readCachedMatches('owner',[],async()=>{throw Error('Unexpected');}),{matches:[],warning:null});await assert.rejects(readCachedMatches('owner',{},async()=>[]));await assert.rejects(readCachedMatches('owner',[match()],async()=>({bad:true})));
});
test('warning headers accept fixed codes only and combine independently with provider diagnostics',async()=>{
 const data=[ranked()];for(const header of ['<script>bad</script>','secret-data','partial extra','complete'])assert.equal((await readJobRefresh(Response.json(data,{headers:{'X-Job-Saved-Results':header}}))).warning,null);
 const out=await readJobRefresh(Response.json(data,{headers:{'X-Job-Saved-Results':'partial','X-Job-Source-Summary':JSON.stringify({coverage:'greenhouse_lever_ashby',status:'partial',attempted:2,successful:1,failed:1,skipped:0})}}));assert.match(out.warning,/job boards/);assert.match(out.warning,/saved results/);
});
test('production cache bounds saved reads, uses authoritative document IDs and returns before source initialization',()=>{
 const s=readFileSync(new URL('../server.ts',import.meta.url),'utf8'),cache=s.slice(s.indexOf('// 1.5 Cache Check'),s.indexOf('// 2. Fetch from enabled sources'));assert.match(cache,/limit\(size\)/);assert.match(cache,/await readPagedCachedMatches/);assert.doesNotMatch(cache,/jobIds.slice/);assert.ok(cache.indexOf("return res.type('application/json').send(body)")<cache.indexOf('await getCompanySources()'));assert.match(cache,/id:d.id/);
});
