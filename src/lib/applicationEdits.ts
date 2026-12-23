const applicationFailures=new WeakMap<object,string>();
function applicationFailure(message:string){const error=Error(message);applicationFailures.set(error,message);return error;}
export function applicationSaveError(error:unknown):string{return (typeof error==='object'&&error!==null?applicationFailures.get(error):undefined)||'Your application could not be saved. Your draft is retained. Please try again.';}
import {readSavedMatch} from './rankedResults';
type Patch=Record<string,string>;
const fields=['status','appliedAt','followUpDate','interviewDate','notes','outcome','cvVersionUsed','coverLetterUsed'];
const statuses=['new','saved','applied','follow_up_needed','interview_scheduled','rejected','offer','archived','dismissed','skipped'];
export function applicationBaseline(value:Record<string,unknown>):Patch {
 return Object.fromEntries(fields.map(key=>[key,typeof value[key]==='string'?value[key]:'']));
}
function editFields(value:unknown,baseline?:Patch):Patch {
 if(!value || typeof value!=='object' || Array.isArray(value))throw applicationFailure('Check your application details before saving.');
 const patch:Patch={};
 for(const [key,v] of Object.entries(value)){
  if(!fields.includes(key))throw applicationFailure('Only application status and details can be edited here.');
  if(v===undefined)continue;
  if(typeof v!=='string' || v.length>20000)throw applicationFailure('Use text up to 20,000 characters per field.');
  if(key==='status' && !statuses.includes(v))throw applicationFailure('Choose a supported application status.');
  if(['appliedAt','followUpDate','interviewDate'].includes(key)){
   // An untouched date is verified against the stored baseline in the transaction.
   if(v && baseline && v===baseline[key])continue;
   if(v && (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z)?$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0,10)!==v.slice(0,10)))throw applicationFailure('Use a valid application, interview or follow-up date.');
  }
  patch[key]=v;
 }
 if(!Object.keys(patch).length)throw applicationFailure('There are no application changes to save.');
 return patch;
}
export async function commitApplicationEdit(deps:{userId:string;jobId:string;details:unknown;baseline?:Patch;isCurrent:()=>boolean;now?:()=>Date;transact:(makePatch:(current:unknown)=>Patch)=>Promise<Patch>}):Promise<Patch> {
 // Snapshot the draft and observed values before any asynchronous work.
 const baseline=deps.baseline?{...deps.baseline}:undefined;
 const input=editFields(deps.details,baseline);
 if(!deps.isCurrent())throw applicationFailure('Account changed. Reload your own results before saving.');
 const saved=await deps.transact(current=>{
  if(!deps.isCurrent())throw applicationFailure('Account changed. Reload your own results before saving.');
  const match=readSavedMatch(current,deps.userId);
  if(!match || match.jobId!==deps.jobId)throw applicationFailure('This saved application could not be verified. Reload your results before saving.');
  if (baseline) {
   const currentBaseline = applicationBaseline(match as unknown as Record<string, unknown>);
   if (fields.some(key => currentBaseline[key] !== baseline[key])) {
    const quickStatus = input.status !== undefined && Object.keys(input).length === 1;
    throw applicationFailure(quickStatus
     ? 'This application changed since you opened it. Reload the page to review the saved application before changing its status.'
     : 'This application changed since you opened it. Your draft is still here. Close and reopen the dialog to review the saved version before editing again.');
   }
  }
  const patch:Patch={...input,updatedAt:(deps.now?.()??new Date()).toISOString()};
  if(patch.status==='applied' && patch.appliedAt===undefined && !match.appliedAt)patch.appliedAt=patch.updatedAt;
  return patch;
 });
 if(!deps.isCurrent())throw applicationFailure('Account changed. Reload your own results before saving.');
 return saved;
}
