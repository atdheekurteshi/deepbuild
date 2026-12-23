export type CopyState={kind:'idle'|'pending'|'success'|'error';message:string};
export const COPY_ERROR='Copy was not confirmed. Your draft is still here. Try again or select the text to copy it.';
export function createConfirmedClipboard(acknowledgmentMs=10_000){let generation=0,busy=false;return{
 invalidate(){generation++;},
 async copy(text:string,write:((text:string)=>Promise<void>)|undefined,current:()=>boolean,publish:(state:CopyState)=>void){
  if(!current())return;
  if(busy){publish({kind:'error',message:'An earlier clipboard request is still finishing. Select the draft text or wait and try again.'});return;}
  if(typeof text!=='string'||!text.trim()||!write){publish({kind:'error',message:COPY_ERROR});return;}
  const mine=++generation;
  const valid=()=>mine===generation&&current();
  busy=true;publish({kind:'pending',message:'Copying…'});
  // The browser write cannot be withdrawn when waiting ends or the draft changes.
  const writing=(async()=>{
   try{await write(text);}
   finally{busy=false;}
  })();
  let timer:ReturnType<typeof setTimeout>|undefined;
  const deadline=new Promise<never>((_,reject)=>{
   timer=setTimeout(()=>reject(Error('Clipboard acknowledgment timed out')),acknowledgmentMs);
  });
  try{await Promise.race([writing,deadline]);if(valid())publish({kind:'success',message:'Copied to clipboard.'});}
  catch{if(valid())publish({kind:'error',message:COPY_ERROR});}
  finally{clearTimeout(timer);}
 }
};}
