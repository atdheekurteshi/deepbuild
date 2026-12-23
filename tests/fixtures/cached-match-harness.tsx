import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {readJobRefresh} from '../../src/lib/readJobRefresh';
import {SourceHealthNotice} from '../../src/components/SourceHealthNotice';
function Fixture(){const[rows,setRows]=useState<any[]>([]),[warning,setWarning]=useState<string|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>{setBusy(true);setError('');try{const result=await readJobRefresh(await fetch('/cached'),{userId:'owner'});setRows(result.matches);setWarning(result.warning);}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 return <main><button disabled={busy} onClick={load}>Load saved results</button>{error&&<p role="alert">{error}</p>}<SourceHealthNotice message={warning}/><p>Loaded: {rows.length}</p><ul>{rows.map(row=><li key={row.id}>{row.title}</li>)}</ul></main>;
}createRoot(document.getElementById('root')!).render(<Fixture/>);
