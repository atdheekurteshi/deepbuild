import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {useConfirmedSave} from '../../src/lib/useConfirmedSave';
import {commitApplicationEdit} from '../../src/lib/applicationEdits';
function Harness(){
 const[draft,setDraft]=useState('Retained application draft'),[open,setOpen]=useState(true),[saved,setSaved]=useState('saved'),save=useConfirmedSave();
 const submit=()=>save.run(async()=>{
  const patch=await commitApplicationEdit({userId:'owner',jobId:'job',details:{notes:draft,status:'applied',appliedAt:'2026-11-12'},isCurrent:()=>true,transact:async make=>{const r=await fetch('/record'),record=await r.json(),patch=make(record);const out=await fetch('/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)});if(!out.ok)throw Error('Your application could not be saved. Please try again.');return patch;}});setSaved(patch.status);
 },()=>setOpen(false));
 return <main><p>Status: {saved}</p>{open?<section role="dialog" aria-label="Application details"><label>Notes<textarea disabled={save.busy} value={draft} onChange={e=>setDraft(e.target.value)}/></label>{save.error&&<p role="alert">{save.error}</p>}<button disabled={save.busy} onClick={submit}>Confirm Application</button></section>:<p>Application saved</p>}</main>;
}createRoot(document.getElementById('root')!).render(<Harness/>);
