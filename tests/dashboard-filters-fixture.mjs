import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

// Reuse the dashboard implementation without mounting Firebase or other app services.
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const start=app.indexOf('const Dashboard =');
const end=app.indexOf('export const ProfileRecoveryNotice',start);
if(start<0||end<0)throw Error('Dashboard fixture could not find the component');
const calendarStart=app.indexOf('function formatApplicationCalendarDate(');
const calendarEnd=app.indexOf('export const JobCard:',calendarStart);
if(calendarStart<0||calendarEnd<0)throw Error('Dashboard fixture could not find the application date helpers');
export const dashboard=app.slice(calendarStart,calendarEnd)+app.slice(start,end);
export const fixtureMatches=[
 {id:'new',title:'New fixture role',matchData:{status:'new',score:89}},
 {id:'saved',title:'Saved fixture role',matchData:{status:'saved',score:90}},
 {id:'applied',title:'Applied fixture role',matchData:{status:'applied',score:88}},
 {id:'interview',title:'Interview fixture role',matchData:{status:'interview_scheduled',score:87}},
 {id:'hidden',title:'Rejected listing fixture',curationStatus:'rejected',matchData:{status:'saved',score:95}},
];
export const followUpFixtureMatches=[
 ...fixtureMatches,
 {id:'undated',title:'Follow-up without a date',matchData:{status:'follow_up_needed'}},
 {id:'due-interview',title:'Overdue interview role',matchData:{status:'interview_scheduled',followUpDate:'2020-01-01'}},
 {id:'future',title:'Future follow-up role',matchData:{status:'follow_up_needed',followUpDate:'2099-12-31'}},
 {id:'closed',title:'Archived role',matchData:{status:'archived',followUpDate:'2020-01-01'}},
 {id:'rejected',title:'Rejected application',matchData:{status:'rejected',followUpDate:'2020-01-01'}},
 {id:'unapplied',title:'Unapplied role',matchData:{status:'saved',followUpDate:'2020-01-01'}},
];
export const calendarFollowUpMatches=[
 {id:'late-today',title:'Due today by its saved date',matchData:{status:'applied',followUpDate:'2026-11-28T23:55:00-08:00'}},
 {id:'early-tomorrow',title:'Scheduled for tomorrow',matchData:{status:'interview_scheduled',followUpDate:'2026-11-29T00:05:00+14:00'}},
 {id:'date-only',title:'Date-only follow-up due today',matchData:{status:'offer',followUpDate:'2026-11-28'}},
 {id:'invalid-day',title:'Invalid stored calendar date',matchData:{status:'applied',followUpDate:'2026-02-30'}},
];
export const iconNames=['AlertCircle','BellRing','Briefcase','ChevronDown','Clock','MessageSquare','RefreshCw','Save','Search','SlidersHorizontal','Star','XCircle'];

export async function buildDashboardFixture(matches=fixtureMatches){
 const result=await build({bundle:true,write:false,platform:'browser',format:'iife',stdin:{
  resolveDir:fileURLToPath(new URL('.',import.meta.url)),
  loader:'tsx',
  contents:`import React,{useState} from 'react';
   import {createRoot} from 'react-dom/client';
   const SourceHealthNotice=()=>null;
   const AddJobByUrl=()=>null;
   const JobCard=({job})=><article>{job.title}</article>;
   const ${iconNames.join('=()=>null,')}=()=>null;
   ${dashboard}
   const Harness=()=>{const [tab,setTab]=useState('search');return <><nav><button onClick={()=>setTab('search')}>Jobs</button><button onClick={()=>setTab('tracker')}>Applications</button></nav><Dashboard tab={tab} onTabChange={setTab} profile={{seniority:'mid',skills:[]}}
      matches={${JSON.stringify(matches)}} isRefreshing={false} onRefresh={()=>{}}
      onUpdateStatus={()=>{}} onUpdateDetails={()=>{}}/></>;};
   createRoot(document.getElementById('root')).render(<Harness/>);`
 }});
 return result.outputFiles[0].text;
}
