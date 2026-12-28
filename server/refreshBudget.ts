import type {RequestHandler} from 'express';
import type {DocumentSnapshot,Firestore} from 'firebase-admin/firestore';
import {createHash} from 'node:crypto';
export type RefreshLimits={user:number;global:number};
export function refreshLimits(env:Record<string,string|undefined>):RefreshLimits|null {
 const count=(s:string|undefined,max:number)=>s && /^[1-9]\d*$/.test(s) && Number.isSafeInteger(Number(s)) && Number(s)<=max?Number(s):0;
 const user=count(env.JOB_REFRESH_USER_DAILY_LIMIT,20),global=count(env.JOB_REFRESH_GLOBAL_DAILY_LIMIT,1000);
 return env.JOB_REFRESH_ENABLED==='true' && user && global?{user,global}:null;
}
const COUNTERS=20;
/** The part of the daily total that counter n may hold. All parts add up to exactly the total. */
const share=(total:number,n:number)=>Math.floor(total/COUNTERS)+(n<total%COUNTERS?1:0);
const BATCH=100;
type Waiting={uid:string;limits:RefreshLimits;resolve:(allowed:boolean)=>void;reject:(error:unknown)=>void};
/**
 * No in-memory fallback: shared storage must atomically reserve both budgets.
 * Firestore handles only about one change per second to a single document, so one counter for
 * everyone fails when many people arrive. The daily total is therefore spread over several
 * counters, and requests that reach this server together are reserved together.
 * Create this once per collection: requests are only grouped within one returned function.
 */
export function firestoreRefreshReservation(db:Firestore,now:()=>Date=()=>new Date(),collectionName='jobRefreshUsage') {
 const queue:Waiting[]=[];let running=false;
 const usage=db.collection(collectionName);
 async function reserveBatch(batch:Waiting[]) {
  const timestamp=now().toISOString(),day=timestamp.slice(0,10),total=Math.min(...batch.map(w=>w.limits.global));
  const attempts=(s:DocumentSnapshot)=>{
   if(!s.exists)return 0;
   const v=s.data();if(v?.day!==day || !Number.isSafeInteger(v?.attempts) || v.attempts<0)throw Error('Unreadable refresh usage');
   return v.attempts as number;
  };
  const userId=(uid:string)=>`${day}_user_${createHash('sha256').update(uid).digest('hex')}`;
  const counters=Array.from({length:COUNTERS},(_,n)=>usage.doc(`${day}_global_${n}`));
  const used=(await db.getAll(...counters)).map(attempts);
  let waiting=used.reduce((sum,count)=>sum+count,0)>=total?[]:batch;
  // Start at a random counter, so servers rarely use the same one at once.
  const first=Math.floor(Math.random()*COUNTERS);
  for(let i=0;i<COUNTERS && waiting.length;i++){
   const n=(first+i)%COUNTERS,allowed=share(total,n);
   if(used[n]>=allowed)continue;
   const people=[...new Set(waiting.map(w=>w.uid))];
   // Firestore may run this more than once, so results are only handed out afterwards.
   const results=await db.runTransaction(async tx=>{
    const [counter,...saved]=await tx.getAll(counters[n],...people.map(uid=>usage.doc(userId(uid))));
    const before=attempts(counter),counts=new Map<string,number|Error>();let count=before;
    people.forEach((uid,at)=>{try{counts.set(uid,attempts(saved[at]));}catch(error){counts.set(uid,error as Error);}});
    const changed=new Set<string>();
    const answers=waiting.map(({uid,limits})=>{
     const mine=counts.get(uid)!;
     if(mine instanceof Error)return mine;
     if(mine>=limits.user)return false;
     if(count>=allowed)return 'full' as const;
     counts.set(uid,mine+1);changed.add(uid);count++;
     return true;
    });
    for(const uid of changed)tx.set(usage.doc(userId(uid)),{day,attempts:counts.get(uid),updatedAt:timestamp});
    if(count>before)tx.set(counters[n],{day,attempts:count,updatedAt:timestamp});
    return answers;
   });
   waiting=waiting.filter((w,at)=>{
    const answer=results[at];
    if(answer==='full')return true;
    if(answer instanceof Error)w.reject(answer);else w.resolve(answer);
    return false;
   });
  }
  // Everything is used up. This changes nothing for requests that already have an answer.
  for(const w of batch)w.resolve(false);
 }
 async function work() {
  running=true;
  while(queue.length){
   const batch=queue.splice(0,BATCH);
   try{await reserveBatch(batch);}catch(error){for(const w of batch)w.reject(error);}
  }
  running=false;
 }
 return (uid:string,limits:RefreshLimits)=>new Promise<boolean>((resolve,reject)=>{
  queue.push({uid,limits,resolve,reject});
  if(!running)void work();
 });
}
export function requireRefreshBudget(deps:{limits:()=>RefreshLimits|null;reserve:(uid:string,limits:RefreshLimits)=>Promise<boolean>}):RequestHandler {
 return async(req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  const limits=deps.limits();
  if(!limits)return res.status(503).json({error:'Live job refresh is not enabled. Your saved results have not changed.'});
  const uid=req.body?.userId;
  if(typeof uid!=='string' || !uid)return res.status(401).json({error:'Sign in before refreshing job results.'});
  try{
   if(!await deps.reserve(uid,limits))return res.status(429).json({error:'The daily refresh limit has been reached. Your saved results have not changed. Try again after midnight UTC.'});
  }catch{return res.status(503).json({error:'Refresh usage could not be checked. Your saved results have not changed. Please try again later.'});}
  // Reservations count failures/cache hits too; no refund/retry can bypass the cap.
  next();
 };
}
