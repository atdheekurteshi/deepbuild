import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {restoreSavedMatches} from '../../src/lib/restoreSavedMatches';
import {SourceHealthNotice} from '../../src/components/SourceHealthNotice';
function Fixture() {
  const [result,setResult]=useState<any>({matches:[],warning:null});
  const [error,setError]=useState(false);
  const [busy,setBusy]=useState(false);
  async function reload() {
    setBusy(true);setError(false);
    try {
      setResult(await restoreSavedMatches('owner',JSON.parse(localStorage.getItem('fixture-matches')||'[]'),async ids=>{
        const response=await fetch('/fixture/listings',{method:'POST',body:JSON.stringify(ids)});
        if(!response.ok) throw Error('read failed');
        return response.json();
      }));
    } catch {setError(true);} finally {setBusy(false);}
  }
  return <main><h1>Saved results</h1><button disabled={busy} onClick={reload}>Reload saved results</button>
    {error ? <p role="alert">Saved results could not be loaded. Please reload.</p> : <>
      <SourceHealthNotice message={result.warning}/>
      <ul>{result.matches.map((job:any)=><li key={job.id}>{job.title} — {job.matchData.status}</li>)}</ul>
    </>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
