import {parsedCv} from './cvIntake';
import type {UserProfile} from '../types';
export const PROFILE_RECOVERY='Your profile save could not be verified. Your draft is kept. Reload saved profile before processing or saving again.';
export function savedProfile(userId:string,value:any):UserProfile {
 if(!value||value.userId!==userId)throw Error('Saved profile belongs to another account or is unreadable.');
 const parsed=parsedCv(value),p=value.privacySettings;
 if(!p||typeof p.cvProcessingConsent!=='boolean'||typeof p.emailAlertsConsent!=='boolean'||typeof p.supportAccessGranted!=='boolean'||![30,90,365,-1].includes(p.dataRetentionDays)||typeof p.gdprAcceptedAt!=='string'||!Number.isFinite(Date.parse(p.gdprAcceptedAt))||typeof value.updatedAt!=='string'||!Number.isFinite(Date.parse(value.updatedAt)))throw Error('Saved profile privacy or date could not be verified.');
 return {...value,...parsed,privacySettings:{cvProcessingConsent:p.cvProcessingConsent,emailAlertsConsent:p.emailAlertsConsent,supportAccessGranted:p.supportAccessGranted,dataRetentionDays:p.dataRetentionDays,gdprAcceptedAt:p.gdprAcceptedAt}};
}
const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const equal=(a:any,b:any)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
type Reader=()=>Promise<unknown|null>;
export function createProfilePersistence(){
 const state=new Map<string,{pending:boolean;recover:boolean;reading:boolean}>();
 const entry=(uid:string)=>{let v=state.get(uid);if(!v){v={pending:false,recover:false,reading:false};state.set(uid,v);}return v;};
 return {
  pending:(uid:string)=>state.get(uid)?.pending??false,
  required:(uid:string)=>state.get(uid)?.recover??false,
  async save(uid:string,input:UserProfile,write:(profile:UserProfile)=>Promise<void>,read:Reader,current:()=>boolean){
   const check=()=>{if(!current())throw Error(PROFILE_RECOVERY);};check();const expected=savedProfile(uid,input),record=entry(uid);
   if(record.pending||record.reading||record.recover)throw Error(PROFILE_RECOVERY);
   record.pending=true;record.recover=true;
   try{
    // A rejected acknowledgement can still follow a commit. Reconcile once,
    // without another write or provider call, only while this request owns UI.
    try{check();await write(expected);}catch{check();}finally{record.pending=false;}
    check();record.reading=true;const actual=savedProfile(uid,await read());check();
    if(!Object.keys(expected).every(key=>equal((actual as any)[key],(expected as any)[key])))throw Error(PROFILE_RECOVERY);
    record.recover=false;return actual;
   }catch{throw Error(PROFILE_RECOVERY);}finally{record.reading=false;}
  },
  async recover(uid:string,read:Reader,current:()=>boolean){
   const record=entry(uid);if(record.pending)throw Error('A profile write is still settling. Wait for it to settle before reloading saved profile.');if(record.reading)throw Error('Saved profile is already loading.');
   const check=()=>{if(!current())throw Error('Account changed. Reload your own saved profile.');};check();record.reading=true;
   try{const raw=await read();check();const actual=raw===null?null:savedProfile(uid,raw);check();record.recover=false;return actual;}
   finally{record.reading=false;}
  },
 };
}
