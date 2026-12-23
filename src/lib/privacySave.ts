import {savedProfile} from './profilePersistence';
import type {UserProfile} from '../types';
export const PRIVACY_SAVE_ERROR='Privacy preferences were not confirmed. Your draft is kept here. Close this panel and reload saved profile before retrying an uncertain save.';
const keys=['cvProcessingConsent','emailAlertsConsent','supportAccessGranted','dataRetentionDays','gdprAcceptedAt'];
function privacy(value:any){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k))||['cvProcessingConsent','emailAlertsConsent','supportAccessGranted'].some(k=>typeof value[k]!=='boolean')||![30,90,365,-1].includes(value.dataRetentionDays)||typeof value.gdprAcceptedAt!=='string'||!Number.isFinite(Date.parse(value.gdprAcceptedAt)))throw Error(PRIVACY_SAVE_ERROR);
 return Object.fromEntries(keys.map(k=>[k,value[k]])) as UserProfile['privacySettings'];
}
const equal=(a:any,b:any)=>keys.every(k=>a[k]===b[k]);
export async function commitPrivacySave(deps:{uid:string;input:unknown;baseline:unknown;current:()=>boolean;transact:(apply:(raw:unknown)=>Record<string,unknown>|null)=>Promise<void>;read:()=>Promise<unknown>;now?:()=>Date}){
 const proposed=privacy(deps.input),baseline=privacy(deps.baseline);
 if(proposed.gdprAcceptedAt!==baseline.gdprAcceptedAt)throw Error(PRIVACY_SAVE_ERROR);
 const check=()=>{if(!deps.current())throw Error(PRIVACY_SAVE_ERROR);};check();
 try{await deps.transact(raw=>{
  check();const actual=savedProfile(deps.uid,raw);
  if(equal(actual.privacySettings,proposed))return null; // Already committed; never rewrite on recovery.
  if(!equal(actual.privacySettings,baseline))throw Error(PRIVACY_SAVE_ERROR);
  return {privacySettings:proposed,updatedAt:(deps.now?.()??new Date()).toISOString()};
 });}catch{check();} // A rejected acknowledgement may follow a commit; read once without rewriting.
 check();const actual=savedProfile(deps.uid,await deps.read());check();
 if(!equal(actual.privacySettings,proposed))throw Error(PRIVACY_SAVE_ERROR);
 return actual;
}
