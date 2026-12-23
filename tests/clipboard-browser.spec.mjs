import {test,expect} from '@playwright/test';
test('blocked clipboard accessor shows recovery instead of an unhandled click error',async({page})=>{const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,get(){throw new DOMException('Private policy detail','SecurityError');}});});await page.goto(process.env.CLIPBOARD_HARNESS_URL||'http://127.0.0.1:4198');await page.getByRole('button',{name:'Copy draft',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Copy was not confirmed');await expect(page.getByRole('button',{name:'Copy draft',exact:true})).toBeEnabled();await expect(page.locator('pre')).toHaveText('Draft ünicode\nLine 2');expect(errors).toEqual([]);});
// Prepared actual CopyTextButton fixture; not executed OS/browser acceptance.
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{test.use({viewport});test('permission failure preserves draft and explicit retry confirms success',async({page})=>{await page.addInitScript(()=>{window.__copyCount=0;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copyCount++;if(window.__copyCount===1)throw Error('Denied');window.__copied=text;}}});});await page.goto(process.env.CLIPBOARD_HARNESS_URL||'http://127.0.0.1:4198');await page.getByRole('button',{name:'Copy draft',exact:true}).click();await expect(page.getByRole('alert')).toContainText('not confirmed');await expect(page.locator('pre')).toHaveText('Draft ünicode\nLine 2');await page.getByRole('button',{name:'Copy draft',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Copied to clipboard.');expect(await page.evaluate(()=>window.__copied)).toBe('Draft ünicode\nLine 2');});test('close hides pending feedback and late acknowledgement',async({page})=>{await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>new Promise(r=>window.__copyResolve=r)}});});await page.goto(process.env.CLIPBOARD_HARNESS_URL||'http://127.0.0.1:4198');await page.getByRole('button',{name:'Copy draft',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Copying…');await page.getByRole('button',{name:'Close draft',exact:true}).click();await page.evaluate(()=>window.__copyResolve());await expect(page.getByText('Copied to clipboard.')).toHaveCount(0);});});

for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`ownership ${viewport.width}px`,()=>{test.use({viewport});test('identical text in new context clears old success and pending acknowledgement',async({page})=>{
 await page.addInitScript(()=>{window.__copyCalls=0;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{window.__copyCalls++;if(window.__copyCalls===2)await new Promise(ok=>window.__copyResolve=ok);}}});});await page.goto(process.env.CLIPBOARD_HARNESS_URL||'http://127.0.0.1:4198');
 await page.getByRole('button',{name:'Copy draft',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Copied to clipboard.');await page.getByRole('button',{name:'Change fixture context',exact:true}).click();await expect(page.getByRole('status')).toHaveCount(0);await expect(page.locator('pre')).toHaveText('Draft ünicode\nLine 2');
 await page.getByRole('button',{name:'Copy draft',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Copying…');await page.getByRole('button',{name:'Change fixture context',exact:true}).click();await page.evaluate(()=>window.__copyResolve());await expect(page.getByRole('status')).toHaveCount(0);await page.getByRole('button',{name:'Copy draft',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Copied to clipboard.');expect(await page.evaluate(()=>window.__copyCalls)).toBe(3);
 });});

for (const viewport of [{width:1280,height:900},{width:390,height:844}]) {
 test.describe(`unconfirmed copy at ${viewport.width}px`, () => {
  test.use({viewport});
  test('draft stays visible and an explicit retry copies the current text after settlement', async ({page}) => {
   await page.addInitScript(() => {
    window.fixtureWrites=[];
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(text) {
     window.fixtureWrites.push(text);
     if(window.fixtureWrites.length===1)return new Promise(resolve=>{window.endFixtureWrite=resolve;});
     return Promise.resolve();
    }}});
   });
   await page.clock.install();
   await page.goto(process.env.CLIPBOARD_HARNESS_URL || 'http://127.0.0.1:4198');
   const button=name=>page.getByRole('button',{name,exact:true});
   await button('Copy draft').press('Enter');
   await expect(page.getByRole('status')).toHaveText('Copying…');
   await page.clock.fastForward(10_001);
   await expect(page.getByRole('alert')).toContainText('Copy was not confirmed');
   await expect(page.locator('pre')).toHaveText('Draft ünicode\nLine 2');
   await button('Change draft').click();
   await button('Copy draft').click();
   await expect(page.getByRole('alert')).toContainText('earlier clipboard request');
   expect(await page.evaluate(()=>window.fixtureWrites)).toEqual(['Draft ünicode\nLine 2']);
   await page.evaluate(()=>window.endFixtureWrite());
   await expect(page.getByRole('status')).toHaveCount(0);
   await button('Copy draft').click();
   await expect(page.getByRole('status')).toHaveText('Copied to clipboard.');
   expect(await page.evaluate(()=>window.fixtureWrites)).toEqual(['Draft ünicode\nLine 2','Updated draft']);
  });
 });
}
