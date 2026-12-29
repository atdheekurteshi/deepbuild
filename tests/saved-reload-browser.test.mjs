import {listing,match} from './fixtures/ranked-listing.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
const require=createRequire(process.env.DEEPBUILD_TEST_DEPS_ROOT
  ? resolve(process.env.DEEPBUILD_TEST_DEPS_ROOT,'package.json') : new URL('../package.json',import.meta.url));
const {chromium}=require('playwright');
const script=readFileSync(new URL('../.test-build/saved-reload-harness.js',import.meta.url));
for (const width of [1100,375]) {
  test(`saved results reload, missing listing and retry at ${width}px`,{timeout:20000},async()=>{
    const browser=await chromium.launch({headless:true,...(process.env.DEEPBUILD_TEST_CHROMIUM ? {executablePath:process.env.DEEPBUILD_TEST_CHROMIUM}: {})});
    const server=createServer((req,res)=>{
      if(req.url==='/harness.js'){res.setHeader('Content-Type','text/javascript');res.end(script);}
      else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/harness.js"></script>');}
    });
    server.listen(0,'127.0.0.1');await once(server,'listening');
    try {
      const page=await browser.newPage({viewport:{width,height:800}});
      const origin=`http://127.0.0.1:${server.address().port}`;
      let mode='ok';
      await page.route('**/*',async route=>{
        assert.ok(route.request().url().startsWith(origin),'external requests forbidden');
        if(route.request().url().endsWith('/fixture/listings')) await route.fulfill({status:mode==='fail'?503:200,contentType:'application/json',body:JSON.stringify(mode==='missing'?[]:[listing('real-1',{title:'Real saved role'})])});
        else await route.continue();
      });
      await page.goto(origin);
      await page.evaluate(saved=>localStorage.setItem('fixture-matches',JSON.stringify(saved)),[match('real-1',90)]);
      const reload=async()=>{await page.getByRole('button',{name:'Reload saved results'}).click();await page.waitForFunction(()=>!document.querySelector('button').disabled);};
      await reload();assert.equal(await page.getByText('Real saved role — saved',{exact:true}).count(),1);
      await page.reload();await reload();assert.equal(await page.getByText('Real saved role — saved',{exact:true}).count(),1);
      mode='missing';await reload();assert.match(await page.getByRole('status').innerText(),/Nothing was changed/);assert.equal(await page.locator('li').count(),0);
      mode='fail';await reload();await page.getByRole('alert').waitFor();
      mode='ok';await reload();assert.equal(await page.getByRole('alert').count(),0);assert.equal(await page.locator('li').count(),1);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('fixture-matches')).length),1);
    }finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  });
}
