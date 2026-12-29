import {ranked} from './fixtures/ranked-listing.mjs';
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
const script=readFileSync(new URL('../.test-build/source-health-harness.js',import.meta.url));
const summary=status=>JSON.stringify({coverage:'greenhouse_lever_ashby',status,attempted:2,
  successful:status==='unavailable'?0:status==='partial'?1:2,failed:status==='unavailable'?2:status==='partial'?1:0,skipped:0});

for (const width of [1100,375]) {
  test(`offline refresh notice preserves results at ${width}px`,{timeout:20000},async()=>{
    const browser=await chromium.launch({headless:true,...(process.env.DEEPBUILD_TEST_CHROMIUM ? {executablePath:process.env.DEEPBUILD_TEST_CHROMIUM}: {})});
    const server=createServer((req,res)=>{
      if(req.url==='/harness.js'){res.setHeader('Content-Type','text/javascript');res.end(script);}
      else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline source-health fixture</title><div id="root"></div><script src="/harness.js"></script>');}
    });
    server.listen(0,'127.0.0.1');await once(server,'listening');
    try {
      const page=await browser.newPage({viewport:{width,height:800}});
      const origin=`http://127.0.0.1:${server.address().port}`;
      let value=summary('partial');
      await page.route('**/*',async route=>{
        assert.ok(route.request().url().startsWith(origin),'no external requests allowed');
        if(route.request().url().endsWith('/fixture/jobs'))await route.fulfill({status:200,headers:{'Content-Type':'application/json',...(value?{'X-Job-Source-Summary':value}:{})},body:JSON.stringify([ranked('valid',70,{title:'Available developer role'})])});
        else await route.continue();
      });
      await page.goto(origin);
      for(const [header,expected] of [[summary('partial'),'may be missing'],[summary('ok'),null],[summary('unavailable'),'other places'],['bad-json',null],[null,null]]){
        value=header;await page.getByRole('button',{name:'Refresh jobs'}).click();
        await page.waitForFunction(()=>!document.querySelector('button').disabled);
        assert.equal(await page.getByText('Available developer role',{exact:true}).count(),1);
        const status=page.getByRole('status');
        if(expected){await status.waitFor();assert.ok((await status.innerText()).includes(expected));assert.equal(await status.getAttribute('aria-live'),'polite');}
        else assert.equal(await status.count(),0);
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');
    }finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  });
}
