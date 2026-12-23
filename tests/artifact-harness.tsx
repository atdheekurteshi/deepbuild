import {readArtifact} from '../src/lib/readArtifact';
import React from 'react';import {createRoot} from 'react-dom/client';import {useArtifact} from '../src/lib/useArtifact';import {ArtifactRecovery} from '../src/components/ArtifactRecovery';
const initialProfile={userId:'fixture',privacySettings:{cvProcessingConsent:true,gdprAcceptedAt:'2026-11-14T00:00:00Z'}},job={id:'fixture'};
const checkedStream=new URLSearchParams(location.search).has('stream');
const request=async(init:RequestInit)=>{
 const response=await fetch('/fixture/artifact',init);
 if(!checkedStream||!response.ok)return response;
 const draft=await readArtifact('cover_letter',response,init.signal??undefined);
 return Response.json({text:draft.fullLetterFormatted});
};
function Tool(){const[profile,setProfile]=React.useState(initialProfile);const[type,setType]=React.useState('cover_letter');const state=useArtifact(type,profile,job,request);return <section><button onClick={()=>setType(v=>v==='cover_letter'?'analysis':'cover_letter')}>Switch tool fixture</button><button onClick={()=>setProfile(v=>({...v}))}>Reload profile fixture</button><ArtifactRecovery {...state}/>{state.data&&<p role="status">{state.data.text}</p>}</section>;}
function Harness(){const[open,setOpen]=React.useState(true);return <main><h1>Optional tool lifecycle fixture</h1><button onClick={()=>setOpen(v=>!v)}>{open?'Close tool':'Open tool'}</button><button onClick={()=>{(globalThis as any).__artifactAccount(null);}}>Sign out fixture</button>{open&&<Tool/>}</main>;}
createRoot(document.getElementById('root')!).render(<Harness/>);
