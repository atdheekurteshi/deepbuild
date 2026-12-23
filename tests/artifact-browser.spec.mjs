import {test,expect} from '@playwright/test';
// Prepared only: actual shared hook/recovery UI with an injected auth observer.
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{test.use({viewport});
 test('failure, explicit retry, cancel and reopen preserve control',async({page})=>{
  let calls=0;await page.route('**/fixture/artifact',async r=>{calls++;await r.fulfill(calls===1?{status:503,json:{}}:{json:{text:'Fixture draft'}});});
  await page.goto(process.env.ARTIFACT_HARNESS_URL||'http://127.0.0.1:4196');await expect(page.getByRole('alert')).toContainText('could not finish');expect(calls).toBe(1);
  await page.getByRole('button',{name:'Try again'}).click();await expect(page.getByRole('status')).toHaveText('Fixture draft');await page.getByRole('button',{name:'Close tool',exact:true}).click();await expect(page.getByText('Fixture draft')).toHaveCount(0);
  await page.getByRole('button',{name:'Open tool',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Fixture draft');await page.getByRole('button',{name:'Sign out fixture'}).click();await expect(page.getByRole('alert')).toContainText('Account changed');await expect(page.getByText('Fixture draft')).toHaveCount(0);
 });
 test('cancel ignores a delayed response; retry is explicit',async({page})=>{let release;await page.route('**/fixture/artifact',async r=>{await new Promise(resolve=>release=resolve);await r.fulfill({json:{text:'Late draft'}}).catch(()=>{});});await page.goto(process.env.ARTIFACT_HARNESS_URL||'http://127.0.0.1:4196');await expect.poll(()=>!!release).toBe(true);await page.getByRole('button',{name:'Cancel request'}).click();await expect(page.getByRole('alert')).toContainText('cancelled');release();await expect(page.getByText('Late draft')).toHaveCount(0);await page.unroute('**/fixture/artifact');await page.route('**/fixture/artifact',r=>r.fulfill({json:{text:'Explicit retry result'}}));await page.getByRole('button',{name:'Try again',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Explicit retry result');await page.getByRole('button',{name:'Close tool',exact:true}).click();await expect(page.getByText('Explicit retry result')).toHaveCount(0);});
 test('stalled tool has a visible deadline and only explicit retry starts another request',async({page})=>{await page.clock.install();let calls=0;await page.route('**/fixture/artifact',async r=>{calls++;if(calls>1)await r.fulfill({json:{text:'Retried draft'}});});await page.goto(process.env.ARTIFACT_HARNESS_URL||'http://127.0.0.1:4196');await expect.poll(()=>calls).toBe(1);await page.clock.fastForward(45001);await expect(page.getByRole('alert')).toContainText('took too long');expect(calls).toBe(1);await page.getByRole('button',{name:'Try again'}).click();await expect(page.getByRole('status')).toHaveText('Retried draft');expect(calls).toBe(2);});
});

for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px retired observer`,()=>{test.use({viewport});test('profile context reload/retired auth callback/exit preserve current tool result',async({page})=>{
 await page.route('**/fixture/artifact',r=>r.fulfill({json:{text:'Current profile draft'}}));await page.goto(process.env.ARTIFACT_HARNESS_URL||'http://127.0.0.1:4196');await expect(page.getByRole('status')).toHaveText('Current profile draft');await page.getByRole('button',{name:'Reload profile fixture',exact:true}).click();await expect.poll(()=>page.evaluate(()=>globalThis.__artifactObserverHistory.length)).toBe(2);await expect(page.getByRole('status')).toHaveText('Current profile draft');await page.evaluate(()=>{globalThis.__artifactObserverHistory[0].next(null);globalThis.__artifactObserverHistory[0].error(Error('Retired fixture observer'));});await expect(page.getByRole('status')).toHaveText('Current profile draft');await expect(page.getByRole('alert')).toHaveCount(0);await page.getByRole('button',{name:'Close tool',exact:true}).click();await page.evaluate(()=>globalThis.__artifactObserverHistory[1].error(Error('Exited observer')));await page.getByRole('button',{name:'Open tool',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Current profile draft');
});});

for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px tool context`,()=>{test.use({viewport});test('switching tools clears prior draft and shows only fresh completion',async({page})=>{let release;await page.route('**/fixture/artifact',async r=>{if(r.request().postDataJSON().type==='cover_letter')return r.fulfill({json:{text:'Old tool draft'}});await new Promise(resolve=>release=resolve);await r.fulfill({json:{text:'Fresh tool draft'}});});await page.goto(process.env.ARTIFACT_HARNESS_URL||'http://127.0.0.1:4196');await expect(page.getByRole('status')).toHaveText('Old tool draft');await page.getByRole('button',{name:'Switch tool fixture'}).click();await expect.poll(()=>!!release).toBe(true);await expect(page.getByText('Old tool draft')).toHaveCount(0);release();await expect(page.getByRole('status')).toHaveText('Fresh tool draft');await page.getByRole('button',{name:'Close tool',exact:true}).click();await expect(page.getByText('Fresh tool draft')).toHaveCount(0);});});


for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
 test.describe(`draft stream cleanup at ${viewport.width}px`,()=>{
  test.use({viewport});
  test('invalid draft releases retry while underlying cancellation remains pending',async({page})=>{
   await page.addInitScript(()=>{
    const fetch=globalThis.fetch;
    window.fixtureRequests=0;
    window.fixtureCancels=0;
    globalThis.fetch=(input,init)=>{
     if(!String(input).endsWith('/fixture/artifact'))return fetch(input,init);
     if(++window.fixtureRequests===1){
      const body=new ReadableStream({cancel(){window.fixtureCancels++;return new Promise(()=>{});}});
      return Promise.resolve(new Response(body,{headers:{'Content-Length':'128001'}}));
     }
     const text='New verified draft';
     return Promise.resolve(Response.json({
      subjectLine:text,salutation:text,openingHook:text,coreValueParagraph:text,
      dachCultureFit:text,closingAndCallToAction:text,fullLetterFormatted:text,pitch60s:text,
     }));
    };
   });
   const url=new URL(process.env.ARTIFACT_HARNESS_URL||'http://127.0.0.1:4196');
   url.searchParams.set('stream','1');
   await page.goto(url.href);
   await expect(page.getByRole('alert')).toContainText('could not finish');
   expect(await page.evaluate(()=>({requests:window.fixtureRequests,cancels:window.fixtureCancels}))).toEqual({requests:1,cancels:1});
   await page.getByRole('button',{name:'Try again',exact:true}).press('Enter');
   await expect(page.getByRole('status')).toHaveText('New verified draft');
   expect(await page.evaluate(()=>window.fixtureRequests)).toBe(2);
   await page.getByRole('button',{name:'Close tool',exact:true}).click();
   await expect(page.getByText('New verified draft')).toHaveCount(0);
  });
 });
}
