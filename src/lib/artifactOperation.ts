export const ARTIFACT_ERROR='This tool could not finish. Your saved results have not changed. Please try again.';
export const ARTIFACT_CANCELLED='Request cancelled. You can try again when ready.';
export const ARTIFACT_TIMEOUT='This tool took too long. Your saved results have not changed. You can try again when ready.';
export const ARTIFACT_DEADLINE_MS=45_000;
/** An abort cannot recall server processing; only the current owner may publish. */
export function createArtifactOperation(){
 let active:AbortController|undefined;
 return {cancel(){active?.abort();active=undefined;},async run(request:(signal:AbortSignal)=>Promise<Response>,isCurrent:()=>boolean,publish:(value:any)=>void,fail:(message:string)=>void,finish:()=>void){
  active?.abort();const controller=new AbortController();active=controller;
  const current=()=>active===controller&&!controller.signal.aborted&&isCurrent();
  if(!current()){active=undefined;return;}
  let timedOut=false,timer:ReturnType<typeof setTimeout>|undefined;
  let onAbort=()=>{};
  const cancelled=new Promise<never>((_,reject)=>{onAbort=()=>reject(new DOMException('Cancelled','AbortError'));controller.signal.addEventListener('abort',onAbort,{once:true});});
  const deadline=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{timedOut=true;reject(Error(ARTIFACT_TIMEOUT));},ARTIFACT_DEADLINE_MS);});
  const work=async()=>{const response=await request(controller.signal);if(!current())return;if(!response.ok)throw Error(ARTIFACT_ERROR);const value=await response.json();if(!current())return;if(!value||typeof value!=='object'||Array.isArray(value)||!Object.keys(value).length)throw Error(ARTIFACT_ERROR);return value;};
  try{const value=await Promise.race([work(),deadline,cancelled]);if(current())publish(value);}
  catch{if(current())fail(timedOut?ARTIFACT_TIMEOUT:ARTIFACT_ERROR);}
  finally{clearTimeout(timer);controller.signal.removeEventListener('abort',onAbort);if(current()){active=undefined;finish();}if(timedOut)controller.abort();}
 }};
}
