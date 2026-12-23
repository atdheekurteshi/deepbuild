import React,{useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {loadSavedJobResults} from '../src/lib/loadSavedJobResults';
import type {JobMatch,JobPosting} from '../src/types';
import {listing,match} from './fixtures/ranked-listing.mjs';
function Harness(){const generation=useRef(0),[result,setResult]=useState<any>({matches:[],warning:null}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
async function reload(){const id=generation.current;setBusy(true);setError('');try{const out=await loadSavedJobResults('owner',async limit=>{const r=await fetch('/fixture/saved?limit='+limit);if(!r.ok)throw Error();const {count}=await r.json();return Array.from({length:count},(_,i)=>({...match(String(i),i%100),id:String(i),createdAt:'2026-11-13T00:00:00Z',status:i===64?'applied':'saved'} as JobMatch));},async ids=>ids.map(id=>listing(id) as JobPosting),()=>generation.current===id);if(id===generation.current)setResult(out);}catch{if(id===generation.current)setError('Saved results could not be loaded. Your saved records have not changed.');}finally{if(id===generation.current)setBusy(false);}}
return <main><h1>Saved results</h1><button disabled={busy} onClick={reload}>Reload saved results</button><button onClick={()=>{generation.current++;setResult({matches:[],warning:null});setError('');setBusy(false);}}>Change account</button>{error&&<p role="alert">{error}</p>}{result.warning&&<p role="status">{result.warning}</p>}<p>Loaded {result.matches.length} saved results</p><ul>{result.matches.map((job:any)=><li key={job.id}>{job.id} — {job.matchData.status}</li>)}</ul></main>;}
createRoot(document.getElementById('root')!).render(<Harness/>);
