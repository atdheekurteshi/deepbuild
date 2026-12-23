import React,{useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {readJobRefresh} from '../src/lib/readJobRefresh';
import type {JobMatch,JobPosting} from '../src/types';
import {listing,match} from './fixtures/ranked-listing.mjs';
function Harness(){const generation=useRef(0),[result,setResult]=useState<any>({matches:[],warning:null}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
async function reload(){const id=generation.current;setBusy(true);setError('');try{const out=await readJobRefresh(await fetch('/fixture/cache-result'),{userId:'owner'});if(id===generation.current)setResult(out);}catch(e){if(id===generation.current)setError((e as Error).message||'Saved history could not be loaded.');}finally{if(id===generation.current)setBusy(false);}}
return <main><h1>Saved results</h1><button disabled={busy} onClick={reload}>Reload saved results</button><button onClick={()=>{generation.current++;setResult({matches:[],warning:null});setError('');setBusy(false);}}>Change account</button>{error&&<p role="alert">{error}</p>}{result.warning&&<p role="status">{result.warning}</p>}<p>Loaded {result.matches.length} saved results</p><ul>{result.matches.map((job:any)=><li key={job.id}>{job.id} — {job.matchData.status}</li>)}</ul></main>;}
createRoot(document.getElementById('root')!).render(<Harness/>);
