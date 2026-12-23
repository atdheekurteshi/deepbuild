import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {readJobRefresh} from '../../src/lib/readJobRefresh';
function Harness(){
 const[row,setRow]=useState({status:'applied',score:25,notes:'Applied before refresh'}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async(path:string)=>{setBusy(true);setError('');try{const result=await readJobRefresh(await fetch(path),{userId:'owner'});setRow(result.matches[0].matchData as any);}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 return <main><button disabled={busy} onClick={()=>load('/refresh')}>Refresh rankings</button><button disabled={busy} onClick={()=>load('/restore')}>Restore saved results</button>{error&&<p role="alert">{error}</p>}<p>Status: {row.status}</p><p>Score: {row.score}</p><p>{row.notes}</p></main>;
}createRoot(document.getElementById('root')!).render(<Harness/>);
