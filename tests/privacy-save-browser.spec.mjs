import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{
 test.use({viewport});
 test('privacy edit → failure retains draft → retry waits for confirmation → cancel/reopen',async({page})=>{
  let mode='fail',release,started,writes=0;
  await page.route('**/fixture/privacy',async route=>{writes++;const data=route.request().postDataJSON();expect(data.input.dataRetentionDays).toBe(90);expect(data.input.gdprAcceptedAt).toBe(data.baseline.gdprAcceptedAt);if(mode==='delay'){started();await new Promise(r=>release=r);}await route.fulfill({status:mode==='fail'?503:200,json:{ok:mode!=='fail'}});});
  // Serve privacy-save-harness.js with root div. This is actual Modal UI, not real Firebase/App auth.
  await page.goto(process.env.DEEPBUILD_PRIVACY_SAVE_URL||'http://127.0.0.1:4199');
  await expect(page.getByRole('dialog',{name:'Privacy preferences'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Delete Account',exact:true})).toHaveCount(0);
  await page.getByLabel('Data retention preference').selectOption('90');await page.getByLabel('CV processing consent').uncheck();
  await page.getByRole('button',{name:'Save Preferences',exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByLabel('Data retention preference')).toHaveValue('90');
  mode='delay';const pending=new Promise(r=>started=r);await page.getByRole('button',{name:'Save Preferences',exact:true}).click();await pending;await expect(page.getByRole('button',{name:'Saving preferences…'})).toBeDisabled();await expect(page.getByRole('button',{name:'Cancel',exact:true})).toBeDisabled();await expect(page.getByLabel('CV processing consent')).toBeDisabled();release();
  await expect(page.getByRole('dialog')).toHaveCount(0);expect(writes).toBe(2);await page.getByRole('button',{name:'Open privacy'}).click();await page.getByRole('button',{name:'Cancel',exact:true}).click();expect(writes).toBe(2);
 });
});
