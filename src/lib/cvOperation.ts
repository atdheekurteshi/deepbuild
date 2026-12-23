export type CvOperation={signal:AbortSignal;current:()=>boolean;check:()=>void;finish:()=>void};
export function createCvOperationGuard(){
 let owner:AbortController|null=null;
 return {
  begin():CvOperation|null{if(owner)return null;const c=new AbortController();owner=c;const current=()=>owner===c&&!c.signal.aborted;return{signal:c.signal,current,check(){if(!current())throw Error('CV operation cancelled');},finish(){if(current()){owner=null;c.abort();}}};},
  cancel(){const c=owner;owner=null;c?.abort();},
  pending:()=>owner!==null,
 };
}
export async function readCvReceipt(path:string,init:RequestInit,operation:CvOperation,request:typeof fetch=fetch){
 operation.check();const response=await request(path,{...init,signal:operation.signal});operation.check();
 if(!response.ok)throw Error('CV processing was not confirmed. Your text is kept. Please retry explicitly.');
 const data=await response.json();operation.check();return data;
}
