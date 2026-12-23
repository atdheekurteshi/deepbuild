import type {UserProfile} from '../types';
export const PREFERENCE_REFRESH_NOTICE='Saved results are still available. Run a new search to apply your current profile and preferences.';
const enums:Record<string,string[]>={targetCountry:['Austria','Germany','Switzerland','Europe'],employmentType:['full-time','part-time','freelance','internship'],workModePreference:['remote','hybrid','on-site','any'],seniority:['junior','mid','senior','lead','executive']};
const lists=['languages','preferredTitles','rolesToAvoid','companiesToExclude','industriesPreferred'];
const texts=['targetCityOrRemote','noticePeriod','visaStatus'];
export function preferencePatch(userId:string,input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input)||(input as any).userId!==userId)throw Error('Reload your own profile before saving preferences.');
 const data=input as Record<string,unknown>,patch:Record<string,unknown>={};
 for(const [key,values]of Object.entries(enums)){if(data[key]===undefined)continue;if(typeof data[key]!=='string'||!values.includes(data[key] as string))throw Error('Choose a supported preference option.');patch[key]=data[key];}
 for(const key of lists){if(data[key]===undefined)continue;const v=data[key];if(!Array.isArray(v)||v.length>100||v.some(x=>typeof x!=='string'||!x.trim()||x.length>200))throw Error('Use up to100 short preference entries.');patch[key]=[...v];}
 for(const key of texts){if(data[key]===undefined)continue;if(typeof data[key]!=='string'||(data[key] as string).length>1000)throw Error('Use short preference text.');patch[key]=data[key];}
 if(data.willingToRelocate!==undefined){if(typeof data.willingToRelocate!=='boolean')throw Error('Check relocation preference.');patch.willingToRelocate=data.willingToRelocate;}
 if(data.minSalary!==undefined){if(typeof data.minSalary!=='number'||!Number.isFinite(data.minSalary)||data.minSalary<0||data.minSalary>100000000)throw Error('Enter a valid nonnegative salary preference.');patch.minSalary=data.minSalary;}
 if(!Object.keys(patch).length)throw Error('There are no supported preferences to save.');return patch;
}
export async function commitPreferenceEdit(deps:{userId:string;input:unknown;isCurrent:()=>boolean;now?:()=>Date;transact:(apply:(current:unknown)=>{patch:Record<string,unknown>;profile:UserProfile})=>Promise<UserProfile>}){
 const input=preferencePatch(deps.userId,deps.input);
 const check=()=>{if(!deps.isCurrent())throw Error('Account changed. Reload your own profile before saving.');};check();
 const profile=await deps.transact(current=>{
  check();if(!current||typeof current!=='object'||Array.isArray(current)||(current as any).userId!==deps.userId)throw Error('Saved profile could not be verified. Reload before saving preferences.');
  const patch={...input,hasFetchedJobs:false,updatedAt:(deps.now?.()??new Date()).toISOString()};
  return{patch,profile:{...current,...patch} as UserProfile};
 });check();return profile;
}
export function createProfileWriteGuard(){let owner:symbol|null=null;return{
 begin(){if(owner)throw Error('A profile save is already in progress. Please wait.');const token=Symbol();owner=token;return{current:()=>owner===token,finish(){if(owner===token)owner=null;}};},invalidate(){owner=null;}
};}
