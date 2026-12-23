import {parseArtifactText,MAX_ARTIFACT_BYTES,ARTIFACT_SCHEMA_ERROR} from './artifactSchema';

export async function readArtifact(type:unknown,response:Response,signal?:AbortSignal){
 const fail=()=>{throw Error(ARTIFACT_SCHEMA_ERROR);};
 const cancelled=()=>new DOMException('Cancelled','AbortError');
 const body=response.body;
 if(signal?.aborted){
  void body?.cancel().catch(()=>{});
  throw cancelled();
 }
 if(!response.ok||!body){
  void body?.cancel().catch(()=>{});
  return fail();
 }
 const announced=response.headers.get('content-length');
 if(announced&&(!/^\d+$/.test(announced)||Number(announced)>MAX_ARTIFACT_BYTES)){
  void body.cancel().catch(()=>{});
  return fail();
 }

 const reader=body.getReader();
 let cancellationRequested=false;
 const cancel=()=>{
  if(cancellationRequested)return;
  cancellationRequested=true;
  // The browser can close this stream before its underlying source acknowledges cancellation.
  void reader.cancel().catch(()=>{});
 };
 signal?.addEventListener('abort',cancel,{once:true});
 const chunks:Uint8Array[]=[];
 let size=0;
 try{
  while(true){
   if(signal?.aborted)throw cancelled();
   const part=await reader.read();
   if(part.done)break;
   size+=part.value.byteLength;
   if(size>MAX_ARTIFACT_BYTES)return fail();
   chunks.push(part.value);
  }
  if(signal?.aborted)throw cancelled();
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  let raw:string;
  try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return fail();}
  return parseArtifactText(type,raw);
 }finally{
  signal?.removeEventListener('abort',cancel);
  cancel();
  reader.releaseLock();
 }
}
