import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {ranked} from './fixtures/ranked-listing.mjs';
const require=createRequire(process.env.DEEPBUILD_TEST_DEPS_ROOT?resolve(process.env.DEEPBUILD_TEST_DEPS_ROOT,'package.json'):new URL('../package.json',import.meta.url));const{chromium}=require('playwright');
const script=readFileSync(new URL('../.test-build/ranked-integrity-harness.js',import.meta.url));
for(const width of [1100,375])test(`verified result → malformed refresh retains old list → retry at ${width}px`,async()=>{
 let mode='good';const s=createServer((req,res)=>{
  if(req.url==='/harness.js'){res.setHeader('Content-Type','text/javascript');return res.end(script);}
  if(req.url==='/fixture/ranked'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify([mode==='bad'?ranked('bad',70,{title:'Unsafe fixture',applyUrl:'javascript:alert(1)'}):ranked(mode==='retry'?'recovered':'good',70,{title:mode==='retry'?'Recovered role':'Verified role'})]));}
  res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/harness.js"></script>');
 });s.listen(0,'127.0.0.1');await once(s,'listening');const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width,height:800}});await page.route('https://**/*',r=>r.abort());await page.goto(`http://127.0.0.1:${s.address().port}`);
  const refresh=async()=>{await page.getByRole('button',{name:'Refresh results'}).click();await page.waitForFunction(()=>!document.querySelector('button').disabled);};
  await refresh();assert.equal(await page.getByText('Verified role',{exact:false}).count(),1);
  mode='bad';await refresh();await page.getByRole('alert').waitFor();assert.equal(await page.getByText('Verified role',{exact:false}).count(),1);assert.equal(await page.getByText('Unsafe fixture',{exact:false}).count(),0);
  mode='retry';await refresh();assert.equal(await page.getByText('Recovered role',{exact:false}).count(),1);assert.equal(await page.getByRole('alert').count(),0);
 }finally{await browser.close();s.closeAllConnections();await new Promise(r=>s.close(r));}
});
