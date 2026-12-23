import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {once} from 'node:events';
import {readCachedMatches} from '../.test-build/server/cachedMatches.mjs';
import {listing,match} from './fixtures/ranked-listing.mjs';
const require=createRequire(process.env.DEEPBUILD_TEST_DEPS_ROOT?resolve(process.env.DEEPBUILD_TEST_DEPS_ROOT,'package.json'):new URL('../package.json',import.meta.url));const{chromium}=require('playwright');
for(const width of [1100,375])test(`cache beyond30 → read failure keeps old rows → partial warning → explicit recovery ${width}px`,async()=>{
 let mode='complete';const saved=Array.from({length:41},(_,i)=>match(String(i))),app=express();app.get('/harness.js',(_q,r)=>r.type('js').send(readFileSync(new URL('../.test-build/cached-match-harness.js',import.meta.url))));
 app.get('/cached',async(_q,r)=>{let calls=0;try{const result=await readCachedMatches('owner',saved,async ids=>{if(++calls===2&&mode==='failure')throw Error('Read failed');return ids.filter(id=>mode!=='partial'||id!=='40').map(id=>listing(id,{title:'Saved role '+id}));});r.setHeader('X-Job-Saved-Results',result.warning?'partial':'complete');r.json(result.matches);}catch{r.status(500).json({error:'Unavailable'});}});
 app.get('/',(_q,r)=>r.send('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/harness.js"></script>'));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');let browser;
 try{browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width,height:800}});await page.route('https://**/*',r=>r.abort());await page.goto(`http://127.0.0.1:${server.address().port}`);const load=async()=>{await page.getByRole('button').click();await page.waitForFunction(()=>!document.querySelector('button').disabled);};
 await load();assert.equal(await page.getByText('Loaded: 41').count(),1);assert.equal(await page.getByText('Saved role 40',{exact:true}).count(),1);
 mode='failure';await load();await page.getByRole('alert').waitFor();assert.equal(await page.getByText('Loaded: 41').count(),1);
 mode='partial';await load();assert.equal(await page.getByText('Loaded: 40').count(),1);await page.getByText('Some saved results',{exact:false}).waitFor();
 mode='complete';await load();assert.equal(await page.getByText('Loaded: 41').count(),1);assert.equal(await page.getByText('Some saved results',{exact:false}).count(),0);
 }finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
