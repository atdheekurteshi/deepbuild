// Prepared fixture using actual dialogs and transaction helper, no Firebase/provider.
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {DetailsModal,JobCard,MarkAppliedModal} from '../src/App';import {commitApplicationEdit} from '../src/lib/applicationEdits';
const initial={userId:'owner',jobId:'job',score:70,status:'saved',notes:'Saved notes',explanation:'Fixture',breakdown:{skills:70},reasons:[],risks:[],recommendedAction:'maybe apply'};
function Harness(){const[mode,setMode]=useState(''),[record,setRecord]=useState(()=>JSON.parse(localStorage.getItem('deepbuild.application-fixture')||'null')||initial),[fail,setFail]=useState(false);const save=async(details:any,baseline:Record<string,string>)=>{await commitApplicationEdit({userId:'owner',jobId:'job',details,baseline,isCurrent:()=>true,transact:async make=>{if(fail)throw Error('private /users/profile/firebase-document path');const latest=JSON.parse(localStorage.getItem('deepbuild.application-fixture')||'null')||record;const patch=make(latest),next={...latest,...patch};localStorage.setItem('deepbuild.application-fixture',JSON.stringify(next));setRecord(next);return patch;}});};if(new URLSearchParams(location.search).has('tracker')){
 const profile={userId:'owner'} as React.ComponentProps<typeof JobCard>['profile'];
 const job={id:'job',title:'Tracker fixture',company:'Fixture company',location:'Offline',
  description:'Fixture listing',fetchedAt:'2026-11-20T10:00:00Z',
  matchData:record} as React.ComponentProps<typeof JobCard>['job'];
 return <main><JobCard profile={profile} job={job} isTracker
  onUpdateStatus={async()=>{}} onUpdateDetails={async(_id,details,baseline)=>{if(baseline)await save(details,baseline);}}/></main>;
 }return <main><button onClick={()=>setMode('details')}>Open details</button><button onClick={()=>setMode('applied')}>Mark applied</button><button onClick={()=>setFail(v=>!v)}>Toggle save failure</button><button onClick={()=>{const next={...record,notes:'Changed elsewhere'};localStorage.setItem('deepbuild.application-fixture',JSON.stringify(next));setRecord(next);}}>Simulate other edit</button><pre data-testid="saved">{JSON.stringify(record)}</pre>{mode==='details'&&<DetailsModal matchData={record} onSave={save} onClose={()=>setMode('')}/>} {mode==='applied'&&<MarkAppliedModal matchData={record} onConfirm={(data,baseline)=>save({...data,status:'applied'},baseline)} onClose={()=>setMode('')}/>}</main>;}
createRoot(document.getElementById('root')!).render(<React.StrictMode><Harness/></React.StrictMode>);
