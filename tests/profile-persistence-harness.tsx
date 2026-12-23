import React from 'react';import {createRoot} from 'react-dom/client';import {ProfileRecoveryNotice} from '../src/App';import {createProfilePersistence} from '../src/lib/profilePersistence';
const ledger=createProfilePersistence();
const v={userId:'u1',fullName:'Fixture',email:'',skills:[],languages:[],seniority:'mid',experience:[],locationPreference:'',parsingConfidence:1,updatedAt:'2026-11-13T20:00:00Z',privacySettings:{cvProcessingConsent:true,emailAlertsConsent:false,dataRetentionDays:30,gdprAcceptedAt:'2026-11-13T20:00:00Z',supportAccessGranted:false}} as any;
function Harness(){
  const [ready,setReady]=React.useState(false),[busy,setBusy]=React.useState(false),[error,setError]=React.useState<string|null>(null),[name,setName]=React.useState('');
  const uncertain=async()=>{try{await ledger.save('u1',v,async()=>{},async()=>{throw Error('Fixture offline');},()=>true);}catch{setReady(true);}};
  const reload=async()=>{
    if(busy)return;setBusy(true);setError(null);
    try{
      const r=await ledger.recover('u1',async()=>{const response=await fetch('/fixture/saved-profile');if(!response.ok)throw Error('Fixture read failed');return response.json();},()=>true);
      setName(r?.fullName||'No saved profile');setReady(false);
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  };
  return <><button onClick={uncertain}>Fixture uncertain save</button>{ready&&<ProfileRecoveryNotice busy={busy} error={error} onReload={reload}/>} {name&&<p role="status">Recovered: {name}</p>}</>;
}
createRoot(document.getElementById('root')!).render(<Harness/>);
