import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {once} from 'node:events';
import {requireRefreshOwner} from '../.test-build/refreshAuth.mjs';
import {requireRefreshBudget} from '../.test-build/refreshBudget.mjs';
const require=createRequire(process.env.DEEPBUILD_TEST_DEPS_ROOT?resolve(process.env.DEEPBUILD_TEST_DEPS_ROOT,'package.json'):new URL('../package.json',import.meta.url));const{chromium}=require('playwright');
for(const width of [1100,375])test(`disabled refresh retains results, explicit retry succeeds, quota retains new result ${width}px`,async()=>{
 let enabled=false,attempts=0,providers=0;const app=express();app.use(express.json());app.get('/harness.js',(_q,r)=>r.type('js').send(readFileSync(new URL('../.test-build/refresh-auth-harness.js',import.meta.url))));
 app.post('/refresh',requireRefreshOwner(async token=>{if(token!=='valid')throw Error('expired');return{uid:'owner'};}),requireRefreshBudget({limits:()=>enabled?{user:1,global:1}:null,reserve:async()=>++attempts<=1}),(_q,r)=>{providers++;r.json({title:'Refreshed role'});});
 app.get('/',(_q,r)=>r.send('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/harness.js"></script>'));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');let browser;
 try{browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width,height:800}});await page.route('https://**/*',r=>r.abort());await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByLabel('Session').selectOption('valid');
 await page.getByRole('button').click();await page.getByRole('alert').waitFor();assert.equal(await page.getByRole('heading',{name:'Saved role'}).count(),1);assert.equal(providers,0);assert.equal(attempts,0);
 enabled=true;await page.getByRole('button').click();await page.getByRole('heading',{name:'Refreshed role'}).waitFor();assert.equal(providers,1);
 await page.getByRole('button').click();await page.getByText('daily refresh limit',{exact:false}).waitFor();assert.equal(await page.getByRole('heading',{name:'Refreshed role'}).count(),1);assert.equal(providers,1);
 }finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
