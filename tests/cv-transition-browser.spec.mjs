import {test,expect} from '@playwright/test';
// Prepared for the existing authenticated offline CVInput fixture, not live providers.
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`CV intake ${viewport.width}`,()=>{
 test.use({viewport});
 test('keyboard chooser and same-file failure/retry preserve draft until success',async({page})=>{
  let calls=0;await page.route('**/api/parse-cv-file',r=>++calls===1?r.fulfill({status:503,json:{error:'Fixture unavailable'}}):r.fulfill({json:{text:'Confirmed fixture replacement'}}));
  await page.goto(process.env.DEEPBUILD_CV_ACCESS_URL||'http://127.0.0.1:4194');const text=page.getByRole('textbox',{name:'CV text'});await text.fill('Original fixture draft');await page.locator('#gdpr-consent').check();const button=page.getByRole('button',{name:'Choose CV file',exact:true});await button.focus();
  const chooser=page.waitForEvent('filechooser');await button.press('Enter');const selected=await chooser;const file={name:'fixture.txt',mimeType:'text/plain',buffer:Buffer.from('Fixture CV')};await selected.setFiles(file);
  await expect(page.getByRole('alert')).toBeVisible();await expect(text).toHaveValue('Original fixture draft');await page.getByLabel('Choose CV file',{exact:true}).setInputFiles(file);await expect.poll(()=>calls).toBe(2);await expect(text).toHaveValue('Confirmed fixture replacement');await expect(page.getByRole('status')).toContainText('Successfully loaded');
 });
 test('edited draft wins over pending file, and leaving suppresses late output',async({page})=>{
  let release;let held=false;await page.route('**/api/parse-cv-file',async r=>{held=true;await new Promise(resolve=>release=resolve);await r.fulfill({json:{text:'Late fixture output'}}).catch(()=>{});});
  await page.goto(process.env.DEEPBUILD_CV_ACCESS_URL||'http://127.0.0.1:4194');await page.locator('#gdpr-consent').check();await page.getByLabel('Choose CV file',{exact:true}).setInputFiles({name:'fixture.txt',mimeType:'text/plain',buffer:Buffer.from('Fixture CV')});await expect.poll(()=>held).toBe(true);const text=page.getByRole('textbox',{name:'CV text'});await text.fill('Edited fixture draft');release();await expect(text).toHaveValue('Edited fixture draft');await expect(page.getByText('Late fixture output',{exact:true})).toHaveCount(0);await page.goBack();
 });
});
