import type {RequestHandler} from 'express';
import {refreshLimits,type RefreshLimits} from './refreshBudget';
import {cvText} from '../src/lib/cvIntake';
export const cvLimits=(env:Record<string,string|undefined>,mode:'parse'|'file')=>{const prefix=mode==='parse'?'CV_AI':'CV_FILE';return refreshLimits({JOB_REFRESH_ENABLED:env[prefix+'_ENABLED'],JOB_REFRESH_USER_DAILY_LIMIT:env[prefix+'_USER_DAILY_LIMIT'],JOB_REFRESH_GLOBAL_DAILY_LIMIT:env[prefix+'_GLOBAL_DAILY_LIMIT']});};
export function cvAccess(deps:{mode:'parse'|'file';enabled:()=>boolean;verify:(token:string)=>Promise<{uid:string}>;limits:()=>RefreshLimits|null;reserve:(uid:string,limits:RefreshLimits)=>Promise<boolean>}):RequestHandler{
 return async(req,res,next)=>{
  res.setHeader('Cache-Control','no-store');const limits=deps.limits();
  if(!deps.enabled()||!limits)return res.status(503).json({error:'This CV service is unavailable. Your text and saved profile have not changed.'});
  const header=req.headers.authorization,token=typeof header==='string'&&/^Bearer [^\s]{1,8192}$/i.test(header)?header.slice(7):null;
  if(!token)return res.status(401).json({error:'Sign in before processing your CV.'});
  let uid:string;try{uid=(await deps.verify(token)).uid;if(typeof uid!=='string'||!uid||uid.length>128||/[\s/\u0000-\u001f]/.test(uid))throw Error('Invalid identity');}catch{return res.status(401).json({error:'Your session could not be verified. Sign in again before processing your CV.'});}
  let claimed:unknown=req.headers['x-cv-user-id'];if(claimed!==undefined){try{if(typeof claimed!=='string')throw Error();claimed=decodeURIComponent(claimed);}catch{return res.status(403).json({error:'You switched accounts. Reload the page and add your CV again.'});}}
  if((claimed!==undefined&&claimed!==uid)||(deps.mode==='parse'&&req.body?.userId!==undefined&&req.body.userId!==uid))return res.status(403).json({error:'You switched accounts. Reload the page and add your CV again.'});
  const consent=deps.mode==='parse'?req.body?.processingConsent===true:req.headers['x-cv-processing-consent']==='true';
  if(!consent)return res.status(400).json({error:'Please explicitly agree to CV processing.'});
  if(deps.mode==='parse'){try{cvText(req.body?.cvText);}catch{return res.status(400).json({error:'Add the text of your CV, up to 20,000 characters.'});}}
  try{if(!await deps.reserve(uid,limits))return res.status(429).json({error:'The daily CV processing limit has been reached. Your text is kept. Try again after midnight UTC.'});}catch{return res.status(503).json({error:'CV usage could not be verified. No new CV processing was started.'});}
  res.locals.cvUid=uid;next();
 };
}
