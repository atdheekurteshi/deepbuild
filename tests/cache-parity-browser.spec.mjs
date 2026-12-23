import {test,expect} from '@playwright/test';
import {ranked} from './fixtures/ranked-listing.mjs';
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{
 test.use({viewport});
 test('520 cached history → invalid/error/oversize recovery → retry → account change',async({page})=>{
  let mode='ok',started,release;
  await page.route('**/fixture/cache-result',async route=>{
   if(mode==='delay'){started();await new Promise(r=>release=r);}
   const rows=Array.from({length:520},(_,i)=>ranked(String(i),50));
   if(mode==='invalid')rows[0].matchData.userId='other';
   await route.fulfill({status:mode==='fail'?503:200,headers:{'Content-Type':'application/json','X-Job-Result-Kind':'saved-cache-v1'},body:mode==='oversize'?' '.repeat(8*1024*1024+1):JSON.stringify(rows)});
  });
  // Serve bundled cache-parity-harness.js with <div id="root">.
  await page.goto(process.env.DEEPBUILD_CACHE_PARITY_URL||'http://127.0.0.1:4198');
  const reload=async()=>{await page.getByRole('button',{name:'Reload saved results',exact:true}).click();await expect(page.getByRole('button',{name:'Reload saved results',exact:true})).toBeEnabled();};
  await reload();await expect(page.locator('li')).toHaveCount(520);
  for(mode of ['invalid','fail','oversize']){await reload();await expect(page.getByRole('alert')).toBeVisible();await expect(page.locator('li')).toHaveCount(520);}
  mode='ok';await reload();await expect(page.getByRole('alert')).toHaveCount(0);
  mode='delay';const entered=new Promise(r=>started=r);await page.getByRole('button',{name:'Reload saved results',exact:true}).click();await entered;await page.getByRole('button',{name:'Change account',exact:true}).click();release();await expect(page.locator('li')).toHaveCount(0);
 });
});
