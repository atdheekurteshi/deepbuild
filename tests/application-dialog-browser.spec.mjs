// Prepared actual-dialog fixture. NOT executed browser acceptance here.
import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px application`,()=>{
 test.use({viewport});
 test('unknown fields remain blank; failed save retains draft, explicit retry and reopen confirm',async({page})=>{
  await page.goto(process.env.DEEPBUILD_APPLICATION_HARNESS_URL||'http://127.0.0.1:4195');await page.evaluate(()=>localStorage.removeItem('deepbuild.application-fixture'));await page.reload();await page.getByRole('button',{name:'Open details',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Application Details',exact:true});await expect(dialog.getByLabel('Application Date',{exact:true})).toHaveValue('');await expect(dialog.getByLabel('CV Version',{exact:true})).toHaveValue('');await dialog.getByLabel('Notes',{exact:true}).fill('Retained draft');await dialog.getByLabel('CV Version',{exact:true}).fill('Reviewed CV2');await page.getByRole('button',{name:'Toggle save failure',exact:true}).click();await dialog.getByRole('button',{name:'Save Details',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('Your application could not be saved. Your draft is retained. Please try again.');await expect(dialog).not.toContainText('/users/profile');await expect(dialog.getByLabel('Notes',{exact:true})).toHaveValue('Retained draft');await expect(dialog.getByLabel('CV Version',{exact:true})).toHaveValue('Reviewed CV2');await dialog.getByLabel('Notes',{exact:true}).fill('');await dialog.getByLabel('Notes',{exact:true}).pressSequentially('Reviewed retry draft');await page.getByRole('button',{name:'Toggle save failure',exact:true}).click();await dialog.getByRole('button',{name:'Save Details',exact:true}).click();await expect(dialog).toHaveCount(0);await page.reload();await page.getByRole('button',{name:'Open details',exact:true}).click();await expect(dialog.getByLabel('Notes',{exact:true})).toHaveValue('Reviewed retry draft');await expect(dialog.getByLabel('CV Version',{exact:true})).toHaveValue('Reviewed CV2');await expect(dialog.getByLabel('Application Date',{exact:true})).toHaveValue('');
 });
 test('changed application rejects old modal; cancel/reopen permits reviewed edit then mark applied',async({page})=>{
  await page.goto(process.env.DEEPBUILD_APPLICATION_HARNESS_URL||'http://127.0.0.1:4195');await page.evaluate(()=>localStorage.removeItem('deepbuild.application-fixture'));await page.reload();await page.getByRole('button',{name:'Open details',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Application Details',exact:true});await dialog.getByLabel('Notes',{exact:true}).fill('Old draft');await page.getByRole('button',{name:'Simulate other edit',exact:true}).click();await dialog.getByRole('button',{name:'Save Details',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('application changed');await expect(dialog.getByLabel('Notes',{exact:true})).toHaveValue('Old draft');await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Open details',exact:true}).click();await expect(dialog.getByLabel('Notes',{exact:true})).toHaveValue('Changed elsewhere');await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Mark applied',exact:true}).click();const applied=page.getByRole('dialog',{name:'Mark as Applied',exact:true});await expect(applied.getByLabel('Notes',{exact:true})).toHaveValue('Changed elsewhere');await applied.getByRole('button',{name:'Confirm Application',exact:true}).click();await expect(applied).toHaveCount(0);await expect(page.getByTestId('saved')).toContainText('"status":"applied"');
 });
 test('cancel leaves saved fields unchanged; freshly reopened details and mark-applied remain usable',async({page})=>{
 await page.goto(process.env.DEEPBUILD_APPLICATION_HARNESS_URL||'http://127.0.0.1:4195');await page.evaluate(()=>localStorage.removeItem('deepbuild.application-fixture'));await page.reload();await page.getByRole('button',{name:'Open details',exact:true}).click();let dialog=page.getByRole('dialog',{name:'Application Details',exact:true});await dialog.getByLabel('Notes',{exact:true}).fill('Discard this unsaved draft');await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await expect(dialog).toHaveCount(0);await page.getByRole('button',{name:'Open details',exact:true}).click();await expect(dialog.getByLabel('Notes',{exact:true})).toHaveValue('Saved notes');await dialog.getByRole('button',{name:'Close Application Details',exact:true}).click();await page.getByRole('button',{name:'Mark applied',exact:true}).click();dialog=page.getByRole('dialog',{name:'Mark as Applied',exact:true});await dialog.getByLabel('Notes',{exact:true}).fill('Discard applied draft');await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Mark applied',exact:true}).click();await expect(dialog.getByLabel('Notes',{exact:true})).toHaveValue('Saved notes');await dialog.getByRole('button',{name:'Confirm Application',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(page.getByTestId('saved')).toContainText('"status":"applied"');
 });
 test('saved dates display, keep their timestamps when untouched, and clear on confirmation', async ({ page }) => {
  await page.goto(process.env.DEEPBUILD_APPLICATION_HARNESS_URL || 'http://127.0.0.1:4195');
  const saved = page.getByTestId('saved');
  await expect(saved).toContainText('"jobId":"job"');
  const original = JSON.parse(await saved.textContent());
  const appliedAt = '2026-11-28T23:20:00-08:00';
  const interviewDate = '2026-11-29T13:00:00+01:00';
  const followUpDate = '2026-11-30T09:00:00+01:00';
  await page.evaluate(record => localStorage.setItem('deepbuild.application-fixture', JSON.stringify(record)), {
   ...original, status: 'saved', appliedAt, interviewDate, followUpDate
  });
  await page.reload();
  await page.getByRole('button', { name: 'Open details' }).click();
  const details = page.getByRole('dialog', { name: 'Application Details' });
  await expect(details.getByLabel('Application Date', { exact: true })).toHaveValue('2026-11-28');
  await expect(details.getByLabel('Interview Date', { exact: true })).toHaveValue('2026-11-29');
  await expect(details.getByLabel('Follow-up Date', { exact: true })).toHaveValue('2026-11-30');
  await details.getByLabel('Notes', { exact: true }).fill('Reviewed notes');
  await details.getByRole('button', { name: 'Save Details' }).click();
  await expect(details).toHaveCount(0);
  await expect(saved).toContainText(interviewDate);
  await expect(saved).toContainText(followUpDate);
  await page.getByRole('button', { name: 'Mark applied' }).click();
  const applied = page.getByRole('dialog', { name: 'Mark as Applied' });
  await expect(applied.getByLabel('Application Date *', { exact: true })).toHaveValue('2026-11-28');
  const date = applied.getByLabel('Follow-up Date (Optional)', { exact: true });
  await expect(date).toHaveValue('2026-11-30');
  await date.fill('');
  await applied.getByRole('button', { name: 'Confirm Application' }).click();
  await expect(applied).toHaveCount(0);
  await page.reload();
  await expect(saved).toContainText('"followUpDate":""');
  await expect(saved).toContainText(appliedAt);
  await expect(saved).toContainText(interviewDate);
  await page.getByRole('button', { name: 'Open details' }).click();
  await expect(details.getByLabel('Follow-up Date', { exact: true })).toHaveValue('');
 });
});

for (const viewport of [{width:1280,height:900},{width:390,height:844}]) {
 test.describe(`Tracker calendar dates at ${viewport.width}px`, () => {
  test.use({
   viewport,
   locale:'en-US',
   timezoneId:viewport.width===1280?'America/Los_Angeles':'Pacific/Auckland',
  });
  test('save, display and reopen the same application and interview dates', async ({page}) => {
   const url=new URL(process.env.DEEPBUILD_APPLICATION_HARNESS_URL||'http://127.0.0.1:4195');
   url.searchParams.set('tracker','');
   await page.goto(url.toString());
   await page.getByRole('button',{name:'Update Tracker',exact:true}).focus();
   await page.keyboard.press('Enter');
   const details=page.getByRole('dialog',{name:'Application Details',exact:true});
   const applied=details.getByLabel('Application Date',{exact:true});
   const interview=details.getByLabel('Interview Date',{exact:true});
   await expect(applied).toHaveValue('');
   await applied.fill('2026-11-27');
   await interview.fill('2026-12-03');
   await details.getByRole('button',{name:'Save Details',exact:true}).click();
   await expect(details).toHaveCount(0);
   await expect(page.getByText('Applied: 11/27/2026',{exact:true})).toBeVisible();
   await expect(page.getByText('Interview: 12/3/2026',{exact:true})).toBeVisible();

   await page.reload();
   await page.getByRole('button',{name:'Update Tracker',exact:true}).click();
   await expect(applied).toHaveValue('2026-11-27');
   await expect(interview).toHaveValue('2026-12-03');
   await interview.fill('2026-12-04');
   await details.getByRole('button',{name:'Cancel',exact:true}).click();
   await expect(page.getByText('Interview: 12/3/2026',{exact:true})).toBeVisible();
  });
 });
}
