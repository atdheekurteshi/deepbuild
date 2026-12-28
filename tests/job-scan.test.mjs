import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSharedJobLists,collectProviderDiagnostics,reportProviderOutcome,findBestJobs} from '../.test-build/job-scan.mjs';

const job=(id,company,extra={})=>({id,company,title:'Engineer',location:'Vienna',source:company,description:'TypeScript',applyUrl:`https://example.com/${id}`,datePosted:new Date().toISOString(),employmentType:'full-time',...extra});
const profile={userId:'owner',skills:['TypeScript','React'],languages:['English'],seniority:'mid',preferredTitles:['Engineer']};

test('people who search together share one download, which is repeated after 15 minutes',async()=>{
 let time=0,downloads=0;const lists=createSharedJobLists(()=>time);
 const download=async()=>{downloads++;reportProviderOutcome('greenhouse','ok',{received:1,accepted:1,skipped:0});return [job('1','A')];};
 const search=()=>collectProviderDiagnostics(()=>lists('a',download));
 const results=await Promise.all(Array.from({length:50},search));
 assert.equal(downloads,1);
 for(const {result,summary} of results){assert.equal(result.length,1);assert.equal(summary.status,'ok');assert.equal(summary.attempted,1);}
 time=14*60_000;await search();assert.equal(downloads,1);
 time=16*60_000;await search();assert.equal(downloads,2);
 await lists('b',download);assert.equal(downloads,3);
});

test('a failed download is reported to everyone and tried again after 30 seconds',async()=>{
 let time=0,works=false,downloads=0;const lists=createSharedJobLists(()=>time);
 const search=()=>collectProviderDiagnostics(()=>lists('a',async()=>{downloads++;reportProviderOutcome('lever',works?'ok':'timeout');return works?[job('1','A')]:[];}));
 assert.equal((await search()).summary.status,'unavailable');assert.equal((await search()).summary.status,'unavailable');assert.equal(downloads,1);
 works=true;time=31_000;assert.equal((await search()).summary.status,'ok');assert.equal(downloads,2);
});

test('a download that throws is not remembered',async()=>{
 const lists=createSharedJobLists();
 await assert.rejects(lists('a',async()=>{throw Error('broken');}));
 assert.equal((await lists('a',async()=>[job('1','A')])).length,1);
});

test('the best job is found even at the end of a long list',()=>{
 const jobs=[...Array.from({length:200},(_,i)=>job(`a${i}`,'A')),job('best','B',{description:'TypeScript and React'})];
 const best=findBestJobs(profile,jobs);
 assert.equal(best.length,40);assert.equal(best[0].job.id,'best');
});

test('equally good jobs take turns between companies, and an unusable listing is left out',()=>{
 const jobs=['A','B','C','D'].flatMap(company=>Array.from({length:100},(_,i)=>job(`${company}${i}`,company)));
 jobs.unshift(job('bad','A',{applyUrl:'not a link'}));
 const best=findBestJobs(profile,jobs);
 for(const company of ['A','B','C','D'])assert.equal(best.filter(({job})=>job.company===company).length,10);
 assert.ok(!best.some(({job})=>job.id==='bad'));
});
