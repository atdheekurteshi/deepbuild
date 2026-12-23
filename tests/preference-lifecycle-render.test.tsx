import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {PreferencesForm} from '../src/App';
test('real preference form renders labeled fields, preserves zero salary and does not offer search before save',()=>{
 const profile:any={userId:'owner',minSalary:0,fullName:'Fixture',skills:[],languages:[],experience:[],privacySettings:{},seniority:'mid'};
 const html=renderToStaticMarkup(<PreferencesForm profile={profile} onSave={async()=>{}} onFindJobs={()=>{throw Error('Search must be explicit');}} setView={()=>{}}/>);
 assert.match(html,/id="preference-minSalary"[^>]*value="0"/);
 for(const field of ['targetCountry','targetCityOrRemote','employmentType','workModePreference','seniority','minSalary','preferredTitles','rolesToAvoid','languages','visaStatus','noticePeriod','companiesToExclude'])assert.ok(html.includes(`for="preference-${field}"`)&&html.includes(`id="preference-${field}"`),field);
 assert.match(html,/Save Preferences/);assert.doesNotMatch(html,/Find My Jobs/);
});
