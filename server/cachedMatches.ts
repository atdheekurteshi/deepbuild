import type {JobPosting,JobMatch} from '../src/types';
import {restoreSavedMatches} from '../src/lib/restoreSavedMatches';
/** Same bounded, owner-checked join as account restoration; no provider fallback. */
export async function readCachedMatches(userId:string,matches:unknown,loadJobs:(ids:string[])=>Promise<JobPosting[]>) {
 if(!Array.isArray(matches) || matches.length>500)throw Error('Saved results exceed the supported cache size or could not be verified.');
 return restoreSavedMatches(userId,matches as JobMatch[],loadJobs);
}

import {loadSavedPages} from '../src/lib/savedPages';
import {validateRankedResults} from '../src/lib/rankedResults';
import {JOB_RESULT_MAX_BYTES} from '../src/lib/jobResultContract';
export const readPagedCachedMatches=loadSavedPages;
export function cachedResultBody(uid:string,matches:unknown):string {
 const body=JSON.stringify(validateRankedResults(matches,uid,2000));
 if(Buffer.byteLength(body,'utf8')>JOB_RESULT_MAX_BYTES)throw Error('Saved cache response exceeds the supported size. Reload saved results instead.');
 return body;
}
