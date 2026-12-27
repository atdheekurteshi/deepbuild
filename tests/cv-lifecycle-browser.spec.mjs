import {test,expect} from '@playwright/test';
// Prepared only: actual CVInput offline fixture. No browser launch in this batch.
for(const viewport of [{width:1280,height:900},{width:390,height:844}]){test.describe(`${viewport.width}px`,()=>{test.use({viewport});test('consent revocation cancels pending parse, retains draft and permits explicit retry',async({page})=>{
 let held=false,release,first=true;
 await page.route('**/api/parse-cv',async r=>{if(first){first=false;held=true;await new Promise(resolve=>release=resolve);}return r.fulfill({json:{fixture:true}}).catch(()=>{});});
 await page.goto(process.env.DEEPBUILD_CV_HARNESS_URL||'http://127.0.0.1:4192');const text=page.getByRole('textbox',{name:'CV text'});await text.fill('Fixture Engineer TypeScript English');await page.locator('#gdpr-consent').check();await page.getByRole('button',{name:/Read my CV|Extract|Analyze|Match/i}).last().click();await expect.poll(()=>held).toBe(true);await page.locator('#gdpr-consent').uncheck();release();await expect(text).toHaveValue('Fixture Engineer TypeScript English');await expect(page.getByText('Fixture profile confirmed',{exact:true})).toHaveCount(0);await page.locator('#gdpr-consent').check();await page.getByRole('button',{name:/Read my CV|Extract|Analyze|Match/i}).last().click();await expect(page.getByText('Fixture profile confirmed',{exact:true})).toBeVisible();
 });});}
