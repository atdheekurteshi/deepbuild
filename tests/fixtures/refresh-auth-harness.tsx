import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {refreshRequest} from '../../src/lib/refreshRequest';
function Harness(){
 const[mode,setMode]=useState('expired'),[result,setResult]=useState('Saved role'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const refresh=async()=>{setBusy(true);setError('');try{const request=await refreshRequest({uid:'owner',...(mode==='guest'?{}:{getIdToken:async()=>mode})},{userId:'owner',privacySettings:{cvProcessingConsent:true,gdprAcceptedAt:'2026-11-13T00:00:00Z'}},()=>true);const r=await fetch('/refresh',request);if(!r.ok)throw Error((await r.json()).error);setResult((await r.json()).title);}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 return <main><label>Session<select value={mode} onChange={e=>setMode(e.target.value)}><option value="expired">Expired</option><option value="valid">Signed in</option><option value="guest">Guest</option></select></label><button disabled={busy} onClick={refresh}>Refresh results</button>{error&&<p role="alert">{error}</p>}<h1>{result}</h1></main>;
}createRoot(document.getElementById('root')!).render(<Harness/>);
