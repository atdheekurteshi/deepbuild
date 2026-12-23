import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {readJobRefresh} from '../../src/lib/readJobRefresh';
function Fixture(){const [rows,setRows]=useState<any[]>([]),[error,setError]=useState<string|null>(null),[busy,setBusy]=useState(false);
 async function refresh(){setBusy(true);setError(null);try{setRows((await readJobRefresh(await fetch('/fixture/ranked'),{userId:'owner'})).matches);}catch{setError('Results could not be verified. Your previous results are kept.');}finally{setBusy(false);}}
 return <main><h1>Ranked results</h1><button disabled={busy} onClick={refresh}>Refresh results</button>{error&&<p role="alert">{error}</p>}<ul>{rows.map(j=><li key={j.id}>{j.title}<a href={j.applyUrl}>Apply</a><span>Score: {j.matchData.score}</span></li>)}</ul></main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
