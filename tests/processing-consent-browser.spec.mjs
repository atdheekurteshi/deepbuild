import {test,expect} from '@playwright/test';
// Prepared only. Serve the bundled processing-consent harness in an HTML #root.
// Desktop/phone scripts test production helper + fixture UI, not actual App acceptance.
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{test.use({viewport});
 test('explicit consent, failure, explicit retry, revocation preserve saved results',async({page})=>{
  let calls=0,fail=true;await page.route('**/fixture/process',async r=>{calls++;expect(r.request().headers().authorization).toBe('Bearer fixture-token');await r.fulfill({status:fail?503:200,json:{fixture:true}});});
  await page.goto(process.env.DEEPBUILD_CONSENT_HARNESS_URL||'http://127.0.0.1:4195');
  await page.getByRole('button',{name:'Request processing'}).click();await expect(page.getByRole('alert')).toContainText('consent is required');expect(calls).toBe(0);
  await page.getByRole('checkbox',{name:'Allow processing'}).check();await page.getByRole('button',{name:'Request processing'}).click();await expect(page.getByRole('alert')).toContainText('saved results are unchanged');expect(calls).toBe(1);
  fail=false;await page.getByRole('button',{name:'Request processing'}).click();await expect(page.getByRole('status')).toHaveText('Fixture result received');expect(calls).toBe(2);
  await page.getByRole('checkbox',{name:'Allow processing'}).uncheck();await page.getByRole('button',{name:'Request processing'}).click();await expect(page.getByRole('alert')).toContainText('consent is required');expect(calls).toBe(2);
 });
});
