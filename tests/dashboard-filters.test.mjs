import {test} from 'node:test';
import assert from 'node:assert/strict';
import {transformSync} from 'esbuild';
import {dashboard,fixtureMatches,followUpFixtureMatches,calendarFollowUpMatches,iconNames} from './dashboard-filters-fixture.mjs';

const code=transformSync(dashboard,{loader:'tsx',jsxFactory:'React.createElement',jsxFragment:'React.Fragment'}).code;
const FixtureCard=()=>null;
const noop=()=>{};
const text=node=>typeof node==='string'||typeof node==='number'?String(node):(node?.children??[]).map(text).join('');
const nodes=node=>node&&typeof node==='object'?[node,...(node.children??[]).flatMap(nodes)]:[];
function renderDashboard(matches=fixtureMatches, asOf){
 const state=[];
 let cursor=0,tree,tab='search';
 const React={Fragment:'fragment',createElement:(type,props,...children)=>({type,props:props??{},children:children.flat(Infinity)})};
 const useState=initial=>{
  const i=cursor++;
  if(!(i in state))state[i]=initial;
  return [state[i],value=>{state[i]=typeof value==='function'?value(state[i]):value;}];
 };
 const FixtureDate=asOf?class extends Date{constructor(...args){super(...(args.length?args:[asOf]));}}:Date;
 const component=new Function('React','useState','SourceHealthNotice','AddJobByUrl','JobCard','Date',...iconNames,code+'\nreturn Dashboard;')(React,useState,noop,noop,FixtureCard,FixtureDate,...iconNames.map(()=>noop));
 function render(){
  cursor=0;
  tree=component({tab,onTabChange:next=>{tab=next;},profile:{seniority:'mid',skills:[]},matches,isRefreshing:false,onRefresh:noop,onUpdateStatus:noop,onUpdateDetails:noop});
 }
 function button(label){return nodes(tree).find(node=>node.type==='button'&&text(node).trim()===label)?.props;}
 render();
 return {button,click(label){const control=button(label);assert.ok(control,label);control.onClick();render();},
         jobs(){return nodes(tree).filter(n=>n.type===FixtureCard).map(n=>n.props.job.id);},
         message(){return text(tree);}};
}

test('saved and applied views remain local to their lists across tab switches',()=>{
 const h=renderDashboard();
 assert.deepEqual(h.jobs(),['new','saved']);
 h.click('Show Saved Only');
 assert.deepEqual(h.jobs(),['saved']);
 h.click('Application Tracker');
 assert.deepEqual(h.jobs(),['applied','interview'],'search filters must not hide applications');
 assert.equal(h.button('Show Saved Only'),undefined);
 h.click('Show Applied Only');
 assert.deepEqual(h.jobs(),['applied']);
 h.click('Matching Search');
 assert.deepEqual(h.jobs(),['saved'],'the saved filter should still apply on return');
 assert.equal(h.button('Show Applied Only'),undefined);
 h.click('Clear All Filters');
 assert.deepEqual(h.jobs(),['new','saved']);
 h.click('Application Tracker');
 assert.deepEqual(h.jobs(),['applied']);
});

test('filtered empty state distinguishes unavailable matches and shows active filter state',()=>{
 const h=renderDashboard(fixtureMatches.filter(job=>job.id==='new'));
 h.click('Show Saved Only');
 assert.deepEqual(h.jobs(),[]);
 assert.match(h.message(),/No matches fit these filters/);
 assert.equal(h.button('Show Saved Only')['aria-pressed'],true);
 h.click('Clear All Filters');
 assert.deepEqual(h.jobs(),['new']);
 assert.equal(h.button('Show Saved Only')['aria-pressed'],false);
 h.click('Application Tracker');
 assert.match(h.message(),/No applications tracked yet/);
});

test('due follow-up counter and reminder share the actionable application list',()=>{
 const h=renderDashboard(followUpFixtureMatches);
 assert.match(h.message(),/Follow Ups2/);
 assert.match(h.message(),/You have 2 applications waiting for a follow-up/);
 h.click('Review Tracker');
 assert.deepEqual(h.jobs(),['undated','due-interview']);
});

test('due follow-up review shows its jobs even under other filters and returns to the previous tracker filter',()=>{
 const h=renderDashboard(followUpFixtureMatches);
 h.click('Application Tracker');
 h.click('Show Applied Only');
 assert.deepEqual(h.jobs(),['applied']);
 h.click('Review Tracker');
 assert.deepEqual(h.jobs(),['undated','due-interview']);
 assert.equal(h.button('Show Applied Only'),undefined);
 h.click('Return to tracker filters');
 assert.deepEqual(h.jobs(),['applied']);
 assert.equal(h.button('Show Applied Only')['aria-pressed'],true);
});

test('matching filters cannot hide tracked applications, while each tab restores its own filters',()=>{
 const h=renderDashboard(fixtureMatches.map(job=>job.id==='saved'
  ? {...job,matchData:{...job.matchData,recommendedAction:'apply now'}}
  : job));
 h.click('Recommended: Apply Now');
 assert.deepEqual(h.jobs(),['saved']);
 h.click('Application Tracker');
 assert.deepEqual(h.jobs(),['applied','interview']);
 h.click('Show Applied Only');
 assert.deepEqual(h.jobs(),['applied']);
 h.click('Matching Search');
 assert.deepEqual(h.jobs(),['saved']);
});

test('clearing tracker filters leaves the matching filters in place',()=>{
 const h=renderDashboard();
 h.click('Show Saved Only');
 h.click('Application Tracker');
 h.click('Show Applied Only');
 h.click('Clear All Filters');
 assert.deepEqual(h.jobs(),['applied','interview']);
 h.click('Matching Search');
 assert.deepEqual(h.jobs(),['saved']);
 assert.equal(h.button('Show Saved Only')['aria-pressed'],true);
});

test('follow-up counter and review use the saved calendar day for legacy timestamps',()=>{
 const h=renderDashboard(calendarFollowUpMatches,new Date(2026,10,28,12).getTime());
 assert.match(h.message(),/You have 2 applications waiting for a follow-up/);
 h.click('Review Tracker');
 assert.deepEqual(h.jobs(),['late-today','date-only']);
 assert.match(h.message(),/2 due for follow-up/);
});

test('an invalid stored calendar day cannot create a due reminder',()=>{
 const h=renderDashboard(calendarFollowUpMatches.filter(job=>job.id==='invalid-day'),new Date(2026,10,28,12).getTime());
 assert.match(h.message(),/Follow Ups0/);
 assert.equal(h.button('Review Tracker'),undefined);
});
