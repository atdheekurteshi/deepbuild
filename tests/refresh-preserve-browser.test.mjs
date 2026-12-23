import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {once} from 'node:events';
import {persistRefreshedMatches} from '../.test-build/persistRefreshedMatches.mjs';
import {restoreSavedMatches} from '../.test-build/restoreSavedMatches.mjs';
import {storage} from './fixtures/refresh-preserve-store.mjs';
import {ranked,match} from './fixtures/ranked-listing.mjs';
const require=createRequire(process.env.DEEPBUILD_TEST_DEPS_ROOT?resolve(process.env.DEEPBUILD_TEST_DEPS_ROOT,'package.json'):new URL('../package.json',import.meta.url));const{chromium}=require('playwright');
for(const width of [1100,375])test(`refresh failure retains application then retry and saved reload preserve status ${width}px`,async()=>{
 const db=storage();db.docs.set('matches/owner_job',match('job',25,{status:'applied',notes:'Applied before refresh'}));db.fail=true;const app=express();
 app.get('/harness.js',(_q,r)=>r.type('js').send(readFileSync(new URL('../.test-build/refresh-preserve-harness.js',import.meta.url))));
 app.get('/refresh',async(_q,r)=>{try{r.json(await persistRefreshedMatches(db,'owner',[ranked('job',90)]));}catch{r.status(500).json({error:'Refresh failed'});}});
 app.get('/restore',async(_q,r)=>r.json((await restoreSavedMatches('owner',[db.docs.get('matches/owner_job')],async()=>[db.docs.get('jobs/job')])).matches));
 app.get('/',(_q,r)=>r.send('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/harness.js"></script>'));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');let browser;
 try{browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width,height:800}});await page.route('https://**/*',r=>r.abort());await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.getByRole('button',{name:'Refresh rankings'}).click();await page.getByRole('alert').waitFor();assert.equal(await page.getByText('Score: 25').count(),1);assert.equal(db.docs.get('matches/owner_job').status,'applied');
 db.fail=false;await page.getByRole('button',{name:'Refresh rankings'}).click();await page.getByText('Score: 90').waitFor();assert.equal(await page.getByText('Status: applied').count(),1);await page.getByRole('button',{name:'Restore saved results'}).click();await page.waitForFunction(()=>!document.querySelector('button').disabled);assert.equal(await page.getByText('Status: applied').count(),1);assert.equal(await page.getByText('Applied before refresh').count(),1);
 }finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
