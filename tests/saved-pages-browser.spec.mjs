import {test,expect} from '@playwright/test';
import {match} from './fixtures/ranked-listing.mjs';
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{
 test.use({viewport});
 test('520 history rows → page failure/retry →2001 overflow → account switch ignores late page',async({page})=>{
  let mode='ok',release,started;
  await page.route('**/fixture/saved-pages?*',async route=>{
   const url=new URL(route.request().url()),after=url.searchParams.get('after'),size=Number(url.searchParams.get('size'));
   const begin=after?Number(after)+1:0,count=mode==='overflow'?2001:520;
   if(mode==='delay'){started();await new Promise(r=>release=r);}
   const rows=Array.from({length:Math.max(0,Math.min(size,count-begin))},(_,i)=>({key:String(begin+i).padStart(5,'0'),value:match(String(begin+i),50,{status:begin+i===519?'applied':'saved'})}));
   await route.fulfill({status:mode==='fail'&&begin>=100?503:200,json:{rows}});
  });
  // Serve the bundled saved-pages-harness.js with <div id="root">.
  await page.goto(process.env.DEEPBUILD_SAVED_PAGES_URL||'http://127.0.0.1:4197');
  const reload=async()=>{await page.getByRole('button',{name:'Reload saved results',exact:true}).click();await expect(page.getByRole('button',{name:'Reload saved results',exact:true})).toBeEnabled();};
  await reload();await expect(page.locator('li')).toHaveCount(520);await expect(page.getByText('519 — applied',{exact:true})).toBeVisible();
  mode='fail';await reload();await expect(page.getByRole('alert')).toBeVisible();await expect(page.locator('li')).toHaveCount(520);
  mode='ok';await reload();await expect(page.getByRole('alert')).toHaveCount(0);
  mode='overflow';await reload();await expect(page.getByRole('alert')).toContainText('2,000');await expect(page.locator('li')).toHaveCount(520);
  mode='delay';const entered=new Promise(r=>started=r);await page.getByRole('button',{name:'Reload saved results',exact:true}).click();await entered;await page.getByRole('button',{name:'Change account',exact:true}).click();release();await expect(page.locator('li')).toHaveCount(0);
 });
});
