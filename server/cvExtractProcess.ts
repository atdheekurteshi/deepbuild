import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {MAX_CV_BYTES,cvText} from '../src/lib/cvIntake';
export function createCvExtractor(options:{workerPath?:string;timeoutMs?:number;maxOutputBytes?:number;maxConcurrent?:number}={}){
 let active=0;
 const timeout=options.timeoutMs??8000,outputLimit=options.maxOutputBytes??160000,capacity=options.maxConcurrent??2;
 return async(buffer:Buffer,kind:'pdf'|'docx',signal?:AbortSignal):Promise<string>=>{
  if(!Buffer.isBuffer(buffer)||!buffer.length||buffer.length>MAX_CV_BYTES||!['pdf','docx'].includes(kind)||signal?.aborted)throw Error('CV extraction cancelled or invalid.');
  if(active>=capacity)throw Error('CV extraction busy.');
  active++;
  return new Promise((resolveText,reject)=>{
   let child:ReturnType<typeof spawn>;
   try{child=spawn(process.execPath,['--max-old-space-size=128',options.workerPath??resolve(process.cwd(),'dist/cv-extract-worker.cjs'),kind],{stdio:['pipe','pipe','ignore'],env:{NODE_ENV:'production',LANG:'C.UTF-8'},windowsHide:true});}
   catch{active--;reject(Error('CV extraction unavailable.'));return;}
   let failure=false,length=0;const chunks:Buffer[]=[];
   const stop=()=>{failure=true;child.kill('SIGKILL');};
   const timer=setTimeout(stop,timeout);signal?.addEventListener('abort',stop,{once:true});
   child.stdout!.on('data',(part:Buffer)=>{length+=part.length;if(length>outputLimit)stop();else chunks.push(part);});
   child.stdin!.on('error',stop);child.on('error',()=>{failure=true;});
   child.once('close',code=>{active--;clearTimeout(timer);signal?.removeEventListener('abort',stop);
    if(failure||code!==0||signal?.aborted){reject(Error('CV extraction did not finish.'));return;}
    try{resolveText(cvText(JSON.parse(Buffer.concat(chunks).toString('utf8')).text));}catch{reject(Error('CV extraction output was invalid.'));}
   });
   if(signal?.aborted)stop();else child.stdin!.end(buffer);
  });
 };
}
export const extractCvFile=createCvExtractor();
