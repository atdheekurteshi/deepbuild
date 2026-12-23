import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DetailsModal,JobCard,MarkAppliedModal} from '../src/App';
test('actual details dialog labels unknown dates/version as empty and names every field/close',()=>{
 const html=renderToStaticMarkup(<DetailsModal matchData={{status:'saved',notes:'Retained'}} onSave={async()=>{}} onClose={()=>{}}/>);assert.ok(html.includes('role="dialog"'));assert.ok(html.includes('aria-label="Application Details"'));assert.ok(html.includes('aria-label="Close Application Details"'));for(let i=0;i<5;i++){assert.ok(html.includes(`for="application-details-${i}"`));assert.ok(html.includes(`id="application-details-${i}"`));}assert.match(html,/id="application-details-0"[^>]*value=""/);assert.match(html,/id="application-details-1"[^>]*value=""/);assert.ok(!html.includes('value="Standard"'));
});
test('actual mark-applied dialog retains real saved date/notes/followup and labels fields',()=>{
 const html=renderToStaticMarkup(<MarkAppliedModal matchData={{status:'saved',notes:'Real notes',appliedAt:'2026-11-10T09:00:00.000Z',followUpDate:'2026-11-20'}} onConfirm={async()=>{}} onClose={()=>{}}/>);assert.ok(html.includes('aria-label="Mark as Applied"'));assert.ok(html.includes('value="2026-11-10"'));assert.ok(html.includes('Real notes'));assert.ok(html.includes('value="2026-11-20"'));for(let i=0;i<3;i++)assert.ok(html.includes(`for="application-mark-${i}"`));
});

function renderTrackerDates(appliedAt: string, interviewDate: string) {
 const profile={userId:'fixture'} as React.ComponentProps<typeof JobCard>['profile'];
 const job={
  id:'job',title:'Tracker fixture',company:'Fixture company',location:'Offline',
  description:'Fixture listing',fetchedAt:'2026-11-20T10:00:00Z',
  matchData:{status:'applied',appliedAt,interviewDate,score:0,reasons:[],risks:[]},
 } as React.ComponentProps<typeof JobCard>['job'];
 return renderToStaticMarkup(<JobCard profile={profile} job={job} isTracker
  onUpdateStatus={async()=>{}} onUpdateDetails={async()=>{}}/>);
}

test('tracker preserves the same calendar days as the editor in negative and positive UTC offsets',()=>{
 const originalZone=process.env.TZ;
 try {
  for (const zone of ['America/Los_Angeles','Pacific/Auckland']) {
   process.env.TZ=zone;
   const applied=new Date(2026,10,27).toLocaleDateString();
   const interview=new Date(2026,11,3).toLocaleDateString();
   const tracker=renderTrackerDates('2026-11-27','2026-12-03');
   assert.ok(tracker.includes(`Applied: ${applied}`),`${zone} tracker application date`);
   assert.ok(tracker.includes(`Interview: ${interview}`),`${zone} tracker interview date`);
   const editor=renderToStaticMarkup(<DetailsModal matchData={{
    status:'applied',appliedAt:'2026-11-27',interviewDate:'2026-12-03',
   }} onSave={async()=>{}} onClose={()=>{}}/>);
   assert.match(editor,/value="2026-11-27"/);
   assert.match(editor,/value="2026-12-03"/);
  }
 } finally {
  if(originalZone===undefined)delete process.env.TZ;
  else process.env.TZ=originalZone;
 }
});

test('tracker displays the stored ISO date of older records and leaves malformed dates blank',()=>{
 const originalZone=process.env.TZ;
 try {
  process.env.TZ='Pacific/Auckland';
  const applied=new Date(2026,10,27).toLocaleDateString();
  const tracker=renderTrackerDates('2026-11-27T23:10:00.000Z','2026-02-30');
  assert.ok(tracker.includes(`Applied: ${applied}`));
  assert.ok(tracker.includes('Interview: —'));
  assert.doesNotMatch(tracker,/Invalid Date/);
 } finally {
  if(originalZone===undefined)delete process.env.TZ;
  else process.env.TZ=originalZone;
 }
});
