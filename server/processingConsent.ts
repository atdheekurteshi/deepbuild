import type {RequestHandler} from 'express';
import {hasProcessingConsent,PROCESSING_CONSENT_ERROR} from '../src/lib/processingConsent';
export function requireStoredProcessingConsent(read:(uid:string)=>Promise<any>):RequestHandler{
 return async(req,res,next)=>{
  res.setHeader('Cache-Control','no-store');const uid=req.body?.userId,profile=req.body?.profile;
  if(typeof uid!=='string'||!uid)return res.status(401).json({error:'Sign in before requesting profile processing.'});
  if(!hasProcessingConsent(profile))return res.status(403).json({error:PROCESSING_CONSENT_ERROR});
  let stored:any;try{stored=await read(uid);}catch{return res.status(503).json({error:'Saved processing consent could not be verified. No new processing was started.'});}
  if(stored?.userId!==uid||!hasProcessingConsent(stored)||stored.privacySettings.gdprAcceptedAt!==profile.privacySettings.gdprAcceptedAt)return res.status(403).json({error:PROCESSING_CONSENT_ERROR});
  next();
 };
}
