import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CVInput} from '../../src/App';
import {parsedCv} from '../../src/lib/cvIntake';
function Fixture(){const [result,setResult]=useState('');return <main><h1>CV intake fixture</h1><CVInput onTextChange={()=>setResult('')} onParse={async(text,privacy)=>{
 const r=await fetch('/api/parse-cv',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cvText:text,processingConsent:privacy.cvProcessingConsent})});
 if(!r.ok)throw Error('Fixture parser unavailable. Your text is kept.');
 setResult(parsedCv(await r.json()).fullName);
 }}/><p data-testid="result">{result}</p></main>;}
createRoot(document.getElementById('root')!).render(<Fixture/>);
