import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {once} from 'node:events';
import {match} from './fixtures/ranked-listing.mjs';
const require=createRequire(process.env.DEEPBUILD_TEST_DEPS_ROOT?resolve(process.env.DEEPBUILD_TEST_DEPS_ROOT,'package.json'):new URL('../package.json',import.meta.url));const{chromium}=require('playwright');
for(const width of [1100,375])test(`failed save retains application draft; explicit retry confirms one patch at ${width}px`,async()=>{
 let fail=true,writes=0,record=match('job',99);const app=express();app.use(express.json());app.get('/harness.js',(_q,r)=>r.type('js').send(readFileSync(new URL('../.test-build/application-edit-harness.js',import.meta.url))));app.get('/record',(_q,r)=>r.json(record));
 app.post('/save',(q,r)=>{if(fail)return r.sendStatus(503);record={...record,...q.body};writes++;r.json({ok:true});});
 app.get('/',(_q,r)=>r.send('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/harness.js"></script>'));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');let browser;
 try{browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width,height:800}});await page.route('https://**/*',r=>r.abort());await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByLabel('Notes').fill('Owner retry draft');await page.getByRole('button',{name:'Confirm Application'}).click();await page.getByRole('alert').waitFor();assert.equal(await page.getByLabel('Notes').inputValue(),'Owner retry draft');assert.equal(await page.getByRole('dialog').count(),1);assert.equal(writes,0);assert.equal(record.score,99);
 fail=false;await page.getByRole('button',{name:'Confirm Application'}).click();await page.getByText('Application saved',{exact:true}).waitFor();assert.equal(await page.getByRole('dialog').count(),0);assert.equal(record.status,'applied');assert.equal(record.notes,'Owner retry draft');assert.equal(record.score,99);assert.equal(writes,1);
 }finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
