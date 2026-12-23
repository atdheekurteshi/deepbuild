import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {SourceHealthNotice} from '../../src/components/SourceHealthNotice';
import {readJobRefresh} from '../../src/lib/readJobRefresh';

function Fixture() {
  const [message,setMessage]=useState<string|null>(null);
  const [jobs,setJobs]=useState<{id:string;title:string}[]>([]);
  const [busy,setBusy]=useState(false);
  async function refresh() {
    setBusy(true);setMessage(null);
    try {
      const response=await fetch('/fixture/jobs');
      const {matches,warning}=await readJobRefresh(response);
      setJobs(matches);
      setMessage(warning);
    } finally {setBusy(false);}
  }
  return <main style={{maxWidth:720,margin:'auto',padding:16}}>
    <h1>Job search</h1><button disabled={busy} onClick={refresh}>Refresh jobs</button>
    <SourceHealthNotice message={message}/>
    <ul>{jobs.map(job=><li key={job.id}>{job.title}</li>)}</ul>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
