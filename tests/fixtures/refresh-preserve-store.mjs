export function storage(){const docs=new Map();let fail=false,retry;return {docs,set fail(v){fail=v;},set retry(v){retry=v;},collection:n=>({doc:id=>`${n}/${id}`}),async runTransaction(fn){
 const execute=async()=>{const staged=new Map();const out=await fn({getAll:async(...refs)=>refs.map(ref=>({exists:docs.has(ref),data:()=>docs.get(ref)})),set:(ref,value,options)=>staged.set(ref,options?.merge?{...docs.get(ref),...value}:value)});return{out,staged};};
 let result=await execute();if(retry){const hook=retry;retry=null;hook(docs);result=await execute();}
 if(fail)throw Error('Commit failed');for(const[k,v]of result.staged)docs.set(k,v);return result.out;
 }};}
