import type {RequestHandler} from 'express';
import type {Firestore} from 'firebase-admin/firestore';
import {createHash} from 'node:crypto';
export type RefreshLimits={user:number;global:number};
export function refreshLimits(env:Record<string,string|undefined>):RefreshLimits|null {
 const count=(s:string|undefined,max:number)=>s && /^[1-9]\d*$/.test(s) && Number.isSafeInteger(Number(s)) && Number(s)<=max?Number(s):0;
 const user=count(env.JOB_REFRESH_USER_DAILY_LIMIT,20),global=count(env.JOB_REFRESH_GLOBAL_DAILY_LIMIT,1000);
 return env.JOB_REFRESH_ENABLED==='true' && user && global?{user,global}:null;
}
/** No in-memory fallback: shared storage must atomically reserve both budgets. */
export function firestoreRefreshReservation(db:Firestore,now:()=>Date=()=>new Date(),collectionName='jobRefreshUsage') {
 return async(uid:string,limits:RefreshLimits)=>{
  const timestamp=now().toISOString(),day=timestamp.slice(0,10);
  const key=createHash('sha256').update(uid).digest('hex');
  const user=db.collection(collectionName).doc(`${day}_user_${key}`),global=db.collection(collectionName).doc(`${day}_global`);
  return db.runTransaction(async tx=>{
   const snapshots=await tx.getAll(user,global);
   const counts=snapshots.map(s=>{
    if(!s.exists)return 0;
    const v=s.data();if(v?.day!==day || !Number.isSafeInteger(v?.attempts) || v.attempts<0)throw Error('Unreadable refresh usage');
    return v.attempts as number;
   });
   if(counts[0]>=limits.user || counts[1]>=limits.global)return false;
   tx.set(user,{day,attempts:counts[0]+1,updatedAt:timestamp});
   tx.set(global,{day,attempts:counts[1]+1,updatedAt:timestamp});
   return true;
  });
 };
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
