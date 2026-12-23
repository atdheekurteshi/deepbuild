import type {JobPosting,JobMatch} from '../types';
import {restoreSavedMatches} from './restoreSavedMatches';
// Read one sentinel beyond the supported size; never silently show a prefix.
export const SAVED_MATCH_READ_LIMIT=501;
export async function loadSavedJobResults(userId:string,loadMatches:(limit:number)=>Promise<JobMatch[]>,loadJobs:(ids:string[])=>Promise<JobPosting[]>,isCurrent:()=>boolean){
 const check=()=>{if(!isCurrent())throw Error('Account changed. Reload your saved results.');};
 check();const matches=await loadMatches(SAVED_MATCH_READ_LIMIT);check();
 return restoreSavedMatches(userId,matches,async ids=>{check();const jobs=await loadJobs(ids);check();return jobs;});
}
