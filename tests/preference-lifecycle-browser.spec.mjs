import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{
 test.use({viewport});
 test('preference draft → failed save → retry → retained saved results → explicit search',async({page})=>{
  let fail=true;await page.route('**/fixture/preferences',r=>r.fulfill({status:fail?503:200,json:{ok:!fail}}));
  await page.goto(process.env.DEEPBUILD_PREFERENCE_HARNESS_URL||'http://127.0.0.1:4196');
  const country=page.getByLabel('Target Country',{exact:true}),salary=page.getByLabel('Minimum Annual Gross Salary (€)',{exact:true});
  await expect(salary).toHaveValue('0');await country.selectOption('Germany');await page.getByRole('button',{name:'Save Preferences',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('try again');await expect(country).toHaveValue('Germany');await expect(page.getByText('Existing saved role remains available',{exact:true})).toBeVisible();await expect(page.getByTestId('scans')).toHaveText('0');
  fail=false;await page.getByRole('button',{name:'Save Preferences',exact:true}).click();await expect(page.getByTestId('saved-country')).toHaveText('Germany');await expect(page.getByRole('status')).toContainText('new search');await expect(page.getByTestId('saved-name')).toHaveText('Current saved name');await expect(page.getByTestId('scans')).toHaveText('0');await page.getByRole('button',{name:'Find My Jobs',exact:true}).click();await expect(page.getByTestId('scans')).toHaveText('1');
 });
 test('pending form locks duplicate submits and old account acknowledgment cannot replace new account',async({page})=>{
  let release,entered;const started=new Promise(r=>entered=r);await page.route('**/fixture/preferences',async r=>{entered();await new Promise(r=>release=r);await r.fulfill({json:{ok:true}});});
  await page.goto(process.env.DEEPBUILD_PREFERENCE_HARNESS_URL||'http://127.0.0.1:4196');await page.getByLabel('Target Country',{exact:true}).selectOption('Germany');await page.getByRole('button',{name:'Save Preferences',exact:true}).click();await started;
  await expect(page.getByLabel('Target Country',{exact:true})).toBeDisabled();await page.locator('form').evaluate(f=>{f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});await expect(page.getByTestId('save-count')).toHaveText('1');
  await page.getByRole('button',{name:'Change fixture account',exact:true}).click();release();await expect(page.getByTestId('account')).toHaveText('other');await expect(page.getByTestId('saved-country')).toHaveText('Austria');await expect(page.getByRole('status')).toHaveCount(0);await expect(page.getByRole('button',{name:'Save Preferences',exact:true})).toBeEnabled();
 });
});
