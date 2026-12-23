import React from 'react';
import {createRoot} from 'react-dom/client';
import {refreshRequest} from '../src/lib/refreshRequest';
// Isolated production-helper fixture; not actual App or Firebase acceptance.
function Harness(){
 const profile=React.useRef({userId:'fixture',privacySettings:{cvProcessingConsent:false,gdprAcceptedAt:'2026-11-13T00:00:00Z'}});
 const [consent,setConsent]=React.useState(false),[message,setMessage]=React.useState('Saved results unchanged'),[error,setError]=React.useState(''),[busy,setBusy]=React.useState(false);
 const locked=React.useRef(false);
 async function process(){if(locked.current)return;locked.current=true;setBusy(true);setError('');try{
  const req=await refreshRequest({uid:'fixture',getIdToken:async()=> 'fixture-token'},profile.current,()=>true);
  const response=await fetch('/fixture/process',req);if(!response.ok)throw Error('Processing unavailable. Your saved results are unchanged. Please retry later.');setMessage('Fixture result received');
 }catch(e){setError((e as Error).message);}finally{locked.current=false;setBusy(false);}}
 return <main><h1>Processing consent fixture</h1><p>Review consent before requesting new processing.</p><label><input type="checkbox" checked={consent} onChange={e=>{profile.current.privacySettings.cvProcessingConsent=e.target.checked;setConsent(e.target.checked);}}/>Allow processing</label><p role="status">{message}</p>{error&&<p role="alert">{error}</p>}<button disabled={busy} onClick={process}>Request processing</button></main>;
}
createRoot(document.getElementById('root')!).render(<Harness/>);
