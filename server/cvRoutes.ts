import express from 'express';
import type {Express,RequestHandler} from 'express';
import {extractCvFile} from './cvExtractProcess';
import {MAX_CV_BYTES,cvFileKind,cvText,parsedCv} from '../src/lib/cvIntake';
export function registerCvRoutes(app:Express,deps:{enabled:()=>boolean;parse:(text:string)=>Promise<unknown>;parseAccess:RequestHandler;fileAccess:RequestHandler}) {
 const deny:RequestHandler=(_req,res)=>{res.status(503).json({error:'CV access verification unavailable.'});};
 app.post('/api/parse-cv',deps.parseAccess||deny,async(req,res)=>{
  if(req.body?.processingConsent!==true)return res.status(400).json({error:'Please explicitly agree to CV processing.'});
  let text:string;try{text=cvText(req.body.cvText);}catch{return res.status(400).json({error:'Add the text of your CV, up to 20,000 characters.'});}
  if(!deps.enabled())return res.status(503).json({error:'CV AI parsing is not enabled. Your saved profile has not changed.'});
  try{res.json(parsedCv(await deps.parse(text)));}catch{res.status(502).json({error:'A valid CV profile could not be created. Your saved profile has not changed.'});}
 });
 app.post('/api/parse-cv-file',deps.fileAccess||deny,(req,res,next)=>{
  if(req.headers['x-cv-processing-consent']!=='true')return res.status(400).json({error:'Please explicitly agree to CV processing before uploading.'});
  next();
 },express.raw({type:'*/*',limit:MAX_CV_BYTES}),async(req,res)=>{
  const cancellation=new AbortController();const cancel=()=>cancellation.abort();res.once('close',cancel);
  try{
   if(!Buffer.isBuffer(req.body))throw Error('Invalid file');
   const name=decodeURIComponent(String(req.headers['x-file-name']??''));
   const kind=cvFileKind(name,String(req.headers['content-type']??''),req.body.length);
   let text:string;
   if(kind==='pdf'){
    if(req.body.subarray(0,5).toString('ascii')!=='%PDF-')throw Error('Invalid PDF');
    text=await extractCvFile(req.body,'pdf',cancellation.signal);
   }else if(kind==='docx'){
    if(!req.body.subarray(0,4).equals(Buffer.from([80,75,3,4])))throw Error('Invalid DOCX');
    text=await extractCvFile(req.body,'docx',cancellation.signal);
   }else{if(req.body.subarray(0,5).toString('ascii')==='%PDF-')throw Error('PDF in text file');text=new TextDecoder('utf-8',{fatal:true}).decode(req.body);}
   res.json({text:cvText(text)});
  }catch(error){if(res.destroyed)return;
   if(error instanceof Error&&error.message==='CV extraction busy.')return res.status(503).json({error:'The CV reader is busy. Please retry, or paste your CV text.'});
   res.status(400).json({error:'Could not read this CV within its reading limits. Try a simpler unencrypted PDF, DOCX or UTF-8 TXT/Markdown file up to 5 MB and 20,000 text characters, or paste your CV text.'});}
  finally{res.removeListener('close',cancel);}
 });
}
