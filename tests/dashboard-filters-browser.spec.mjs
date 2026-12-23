import {test,expect} from '@playwright/test';
import {buildDashboardFixture,followUpFixtureMatches,calendarFollowUpMatches} from './dashboard-filters-fixture.mjs';

let script;
test.beforeAll(async()=>{script=await buildDashboardFixture();});

for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
 test.describe(`search and tracker filters at ${viewport.width}px`,()=>{
  test.use({viewport});
  test('saved filter survives search return without hiding tracked applications',async({page})=>{
   await page.setContent('<div id="root"></div>');
   await page.addScriptTag({content:script});
   const saved=page.getByRole('button',{name:'Show Saved Only',exact:true});
   const applied=page.getByRole('button',{name:'Show Applied Only',exact:true});
   const titles=page.getByRole('article');
   await saved.press('Enter');
   await expect(saved).toHaveAttribute('aria-pressed','true');
   await expect(titles).toHaveText(['Saved fixture role']);
   await page.getByRole('button',{name:'Application Tracker',exact:true}).press('Enter');
   await expect(saved).toHaveCount(0);
   await expect(titles).toHaveText(['Applied fixture role','Interview fixture role']);
   await applied.click();
   await expect(titles).toHaveText(['Applied fixture role']);
   await page.getByRole('button',{name:'Matching Search',exact:true}).click();
   await expect(applied).toHaveCount(0);
   await expect(titles).toHaveText(['Saved fixture role']);
   await page.getByRole('button',{name:'Clear All Filters',exact:true}).click();
   await expect(titles).toHaveText(['New fixture role','Saved fixture role']);
   await page.getByRole('button',{name:'Application Tracker',exact:true}).click();
   await expect(applied).toHaveAttribute('aria-pressed','true');
   await expect(titles).toHaveText(['Applied fixture role']);
  });

  test('recommendation and clear actions stay on the current tab',async({page})=>{
   await page.setContent('<div id="root"></div>');
   await page.addScriptTag({content:script});
   const button=name=>page.getByRole('button',{name,exact:true});
   const titles=page.getByRole('article');
   await button('Recommended: Apply Now').press('Enter');
   await expect(titles).toHaveCount(0);
   await button('Application Tracker').press('Enter');
   await expect(titles).toHaveText(['Applied fixture role','Interview fixture role']);
   await button('Show Applied Only').click();
   await button('Clear All Filters').click();
   await expect(titles).toHaveText(['Applied fixture role','Interview fixture role']);
   await button('Matching Search').click();
   await expect(button('Recommended: Apply Now')).toHaveAttribute('aria-pressed','true');
   await expect(page.getByText('No matches fit these filters',{exact:true})).toBeVisible();
  });
 });
}

for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
 test.describe(`follow-up review ${viewport.width}px`,()=>{
  test.use({viewport,timezoneId:'UTC'});
  test('the follow-up reminder shows due jobs and returns to prior tracker filters',async({page})=>{
   await page.setContent('<div id="root"></div>');
   await page.addScriptTag({content:await buildDashboardFixture(followUpFixtureMatches)});
   await page.getByRole('button',{name:'Application Tracker',exact:true}).press('Enter');
   await page.getByRole('button',{name:'Show Applied Only',exact:true}).press('Enter');
   const titles=page.getByRole('article');
   await expect(titles).toHaveText(['Applied fixture role']);
   await expect(page.getByText('You have 2 applications waiting for a follow-up.',{exact:true})).toBeVisible();
   await page.getByRole('button',{name:'Review Tracker',exact:true}).press('Enter');
   await expect(page.getByRole('heading',{name:'Follow-ups Due',exact:true})).toBeVisible();
   await expect(page.getByRole('status')).toHaveText('2 due for follow-up');
   await expect(titles).toHaveText(['Follow-up without a date','Overdue interview role']);
   await page.getByRole('button',{name:'Return to tracker filters',exact:true}).press('Enter');
   await expect(titles).toHaveText(['Applied fixture role']);
   await expect(page.getByRole('button',{name:'Show Applied Only',exact:true})).toHaveAttribute('aria-pressed','true');
  });

  test('legacy timestamp reminders follow the stored calendar date',async({page})=>{
   await page.setContent('<div id="root"></div>');
   await page.evaluate(()=>{
    const OriginalDate=Date;
    const now=OriginalDate.parse('2026-11-28T12:00:00Z');
    window.Date=class extends OriginalDate{
     constructor(...args){super(...(args.length?args:[now]));}
    };
   });
   await page.addScriptTag({content:await buildDashboardFixture(calendarFollowUpMatches)});
   await expect(page.getByText('You have 2 applications waiting for a follow-up.',{exact:true})).toBeVisible();
   await page.getByRole('button',{name:'Review Tracker',exact:true}).press('Enter');
   await expect(page.getByRole('status')).toHaveText('2 due for follow-up');
   await expect(page.getByRole('article')).toHaveText(['Due today by its saved date','Date-only follow-up due today']);
   await page.getByRole('button',{name:'Return to tracker filters',exact:true}).press('Enter');
   await expect(page.getByRole('article')).toHaveCount(4);
  });
 });
}
