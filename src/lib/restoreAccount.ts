import {savedProfile} from './profilePersistence';
import {preferencePatch} from './preferenceEdits';
import type {UserProfile} from '../types';
export const ACCOUNT_RESTORE_ERROR='Your saved profile and results could not be verified. They have not been changed. Reload saved results to try again.';
export const LEGACY_PROFILE_ERROR='Your saved profile uses an older or incomplete format and needs review. It has not been changed. Reload saved results to retry; no new CV processing has started.';
export class LegacyProfileError extends Error{constructor(){super(LEGACY_PROFILE_ERROR);}}
export function requireServerSnapshot(snapshot:any){if(snapshot?.metadata?.fromCache!==false||snapshot?.metadata?.hasPendingWrites!==false)throw Error(ACCOUNT_RESTORE_ERROR);}
export function restoredProfile(uid:string,value:any):UserProfile{
 if(!value||typeof value!=='object'||Array.isArray(value)||value.userId!==uid)throw Error(ACCOUNT_RESTORE_ERROR);
 if(value.privacySettings===undefined||value.updatedAt===undefined)throw new LegacyProfileError();
 const missingConfidence=value.parsingConfidence===undefined;
 // Validate older optional confidence without inventing a stored/displayed score.
 const checked=savedProfile(uid,{...value,parsingConfidence:missingConfidence?0:value.parsingConfidence});
 if(missingConfidence)delete checked.parsingConfidence;
 if(checked.hasFetchedJobs!==undefined&&typeof checked.hasFetchedJobs!=='boolean')throw Error(ACCOUNT_RESTORE_ERROR);
 const keys=['targetCountry','employmentType','workModePreference','seniority','languages','preferredTitles','rolesToAvoid','companiesToExclude','industriesPreferred','targetCityOrRemote','noticePeriod','visaStatus','willingToRelocate','minSalary'];
 const preferences=Object.fromEntries(keys.filter(k=>value[k]!==undefined).map(k=>[k,value[k]]));
 if(Object.keys(preferences).length)preferencePatch(uid,{userId:uid,...preferences});
 return checked;
}
export async function loadAccountSnapshot<T>(uid:string,readProfile:()=>Promise<any>,readResults:(profile:UserProfile)=>Promise<T>,current:()=>boolean):Promise<{kind:'missing'}|{kind:'ready';profile:UserProfile;results:T}>{
 const check=()=>{if(!current())throw Error('Account changed. Reload your own saved results.');};
 check();const snapshot=await readProfile();check();requireServerSnapshot(snapshot);
 if(typeof snapshot.exists!=='function'||typeof snapshot.data!=='function')throw Error(ACCOUNT_RESTORE_ERROR);
 if(!snapshot.exists())return{kind:'missing'};
 const profile=restoredProfile(uid,snapshot.data());check();const results=await readResults(profile);check();
 return{kind:'ready',profile,results};
}
