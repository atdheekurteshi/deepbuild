import {useEffect,useRef,useState} from 'react';
import {applicationSaveError} from './applicationEdits';
/** Keep drafts visible on failure; never close or claim success before confirmation. */
export function useConfirmedSave(closeOnSaved=false){
 const[busy,setBusy]=useState(false),[error,setError]=useState('');const pending=useRef<object|null>(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;pending.current=null;setBusy(false);setError('');return()=>{mounted.current=false;pending.current=null;};},[]);
 const run=async(action:()=>Promise<unknown>,onSaved:()=>void=()=>{})=>{
  if(!mounted.current||pending.current)return;
  const request={};pending.current=request;const current=()=>mounted.current&&pending.current===request;setBusy(true);setError('');
  try{await action();if(current()){if(closeOnSaved)mounted.current=false;onSaved();}}
  catch(e){if(current())setError(applicationSaveError(e));}
  finally{const owned=current();if(pending.current===request)pending.current=null;if(owned)setBusy(false);}
 };
 const dismiss=(onClose:()=>void)=>{if(!mounted.current||pending.current)return;mounted.current=false;onClose();};
 const canEdit=()=>mounted.current&&!pending.current;
 return{busy,error,run,dismiss,canEdit};
}
