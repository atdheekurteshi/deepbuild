import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{
 test.use({viewport});
 test('65 saved results → read failure retains list → retry → overflow refuses prefix → switched account ignores late read',async({page})=>{
  let mode='ok',release,started;
  await page.route('**/fixture/saved?*',async route=>{expect(new URL(route.request().url()).searchParams.get('limit')).toBe('501');if(mode==='delay'){started();await new Promise(r=>release=r);}await route.fulfill({status:mode==='fail'?503:200,json:{count:mode==='overflow'?501:65}});});
  // Serve saved-lifecycle-harness.js in a local HTML page with <div id="root">.
  await page.goto(process.env.DEEPBUILD_SAVED_HARNESS_URL||'http://127.0.0.1:4195');
  const reload=async()=>{await page.getByRole('button',{name:'Reload saved results',exact:true}).click();await expect(page.getByRole('button',{name:'Reload saved results',exact:true})).toBeEnabled();};
  await reload();await expect(page.locator('li')).toHaveCount(65);await expect(page.getByText('64 — applied',{exact:true})).toBeVisible();
  mode='fail';await reload();await expect(page.getByRole('alert')).toContainText('not changed');await expect(page.locator('li')).toHaveCount(65);
  mode='ok';await reload();await expect(page.getByRole('alert')).toHaveCount(0);
  mode='overflow';await reload();await expect(page.getByRole('alert')).toBeVisible();await expect(page.locator('li')).toHaveCount(65);
  mode='delay';const entered=new Promise(r=>started=r);await page.getByRole('button',{name:'Reload saved results',exact:true}).click();await entered;await page.getByRole('button',{name:'Change account',exact:true}).click();release();await expect(page.locator('li')).toHaveCount(0);
 });
});
