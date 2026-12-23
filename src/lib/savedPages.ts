import type {JobMatch,JobPosting} from '../types';
import {restoreSavedMatches} from './restoreSavedMatches';
export const SAVED_HISTORY_MAX=2000;
export const SAVED_HISTORY_PAGE=100;
export const SAVED_HISTORY_DEADLINE=45000;
export const SAVED_HISTORY_LIMIT_ERROR='Your saved history exceeds the supported 2,000 records. Nothing was changed or partially loaded. History review is required; starting a new search will not repair this.';
type PageRow={key:string;value:JobMatch};
/** Ordered document-ID pages; read-only, bounded and published only after every join succeeds. */
export async function loadSavedPages(uid:string,readPage:(after:string|null,size:number)=>Promise<PageRow[]>,readJobs:(ids:string[])=>Promise<JobPosting[]>,current:()=>boolean,options:{now?:()=>number;deadlineMs?:number}={}) {
 const now=options.now??Date.now,end=now()+(options.deadlineMs??SAVED_HISTORY_DEADLINE);
 const check=()=>{if(!current())throw Error('Account changed. Reload your own saved history.');if(now()>=end)throw Error('Saved history loading timed out. Reload saved results to try again.');};
 const read=async<T>(fn:()=>Promise<T>):Promise<T>=>{check();let timer:ReturnType<typeof setTimeout>|undefined;try{const value=await Promise.race([fn(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Saved history loading timed out. Reload saved results to try again.')),Math.max(1,end-now()));})]);check();return value;}finally{if(timer!==undefined)clearTimeout(timer);}};
 const rows:JobMatch[]=[],seen=new Set<string>();let after:string|null=null;
 while(true){
  const size=Math.min(SAVED_HISTORY_PAGE,SAVED_HISTORY_MAX+1-rows.length);
  const page=await read(()=>readPage(after,size));
  if(!Array.isArray(page)||page.length>size)throw Error('Saved history page could not be verified.');
  for(const item of page){if(!item||typeof item.key!=='string'||!item.key||item.key.length>1500||item.key.includes('/')||seen.has(item.key))throw Error('Saved history cursor could not be verified.');seen.add(item.key);rows.push(item.value);}
  if(rows.length>SAVED_HISTORY_MAX)throw Error(SAVED_HISTORY_LIMIT_ERROR);
  if(page.length<size)break;
  after=page[page.length-1].key;
 }
 const restored=await restoreSavedMatches(uid,rows,ids=>read(()=>readJobs(ids)),SAVED_HISTORY_MAX);check();return restored;
}
