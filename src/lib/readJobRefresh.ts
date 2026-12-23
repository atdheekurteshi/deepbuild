import {JOB_RESULT_MAX_BYTES,JOB_RESULT_KIND_HEADER,SAVED_CACHE_KIND} from './jobResultContract';
import {savedResultsWarning,SAVED_RESULTS_HEADER} from './savedResults';
import { sourceHealthWarning, SOURCE_SUMMARY_HEADER } from './sourceHealth';
import {validateRankedResults,type RankedListing} from './rankedResults';

/** Verify the complete result contract before a caller can replace saved state. */
export async function readJobRefresh(response: Response, options: {userId?:string;readTimeoutMs?:number}={}): Promise<{matches: RankedListing[]; warning: string | null}> {
  if (!response.ok) throw new Error('Job search could not be refreshed. Please try again.');
  let payload: unknown;
  try {
    const length=response.headers.get('Content-Length');
    if(length!==null && (!/^\d+$/.test(length) || Number(length)>JOB_RESULT_MAX_BYTES))throw Error('Response size');
    if(!response.body)throw Error('Missing response');
    const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,text='',timer:ReturnType<typeof setTimeout>|undefined;
    const deadline=new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Read deadline')),Math.max(1,Math.min(options.readTimeoutMs??45000,45000)));});
    try { while(true){const {done,value}=await Promise.race([reader.read(),deadline]);if(done)break;bytes+=value.byteLength;if(bytes>JOB_RESULT_MAX_BYTES)throw Error('Response size');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();payload=JSON.parse(text); }
    finally {if(timer!==undefined)clearTimeout(timer);void reader.cancel().catch(()=>{});reader.releaseLock();}
  }
  catch { void response.body?.cancel().catch(()=>{});throw new Error('Job search returned an unreadable response. Please try again.'); }
  if (!Array.isArray(payload)) throw new Error('Job search returned an unexpected response. Please try again.');
  return { matches: validateRankedResults(payload,options.userId,response.headers.get(JOB_RESULT_KIND_HEADER)===SAVED_CACHE_KIND?2000:500), warning: [sourceHealthWarning(response.headers.get(SOURCE_SUMMARY_HEADER)),savedResultsWarning(response.headers.get(SAVED_RESULTS_HEADER))].filter(Boolean).join(" ") || null };
}
