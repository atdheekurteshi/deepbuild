import {test} from 'node:test';import assert from 'node:assert/strict';
import {CopyTextButton} from '../src/components/CopyTextButton';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('actual click handles a throwing clipboard getter, retains draft and permits explicit retry',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');const receipts:any[]=[];(globalThis as any).__copyReceipts=receipts;
 let blocked=true,calls=0;const copied:string[]=[];
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{get clipboard(){if(blocked)throw new DOMException('Private policy detail','SecurityError');return{writeText:async(text:string)=>{calls++;copied.push(text);}};}}});
 try{const text='Saved draft ü\nLine 2',element:any=CopyTextButton({text,label:'Copy draft'}),button=element.props.children[0];
  button.props.onClick();await flush();assert.deepEqual(receipts.map(r=>r.state.kind),['idle','pending','error']);assert.doesNotMatch(receipts.at(-1).state.message,/Private policy/);assert.equal(calls,0);
  blocked=false;button.props.onClick();await flush();assert.deepEqual(receipts.slice(-2).map(r=>r.state.kind),['pending','success']);assert.deepEqual(copied,[text]);assert.equal(receipts.at(-1).text,text);
 }finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete(globalThis as any).navigator;}
});
test('actual click with unavailable clipboard reports safe failure without success',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');const receipts:any[]=[];(globalThis as any).__copyReceipts=receipts;Object.defineProperty(globalThis,'navigator',{configurable:true,value:{}});
 try{const element:any=CopyTextButton({text:'Retained draft'});element.props.children[0].props.onClick();await flush();assert.deepEqual(receipts.map(r=>r.state.kind),['idle','pending','error']);assert.equal(receipts.at(-1).text,'Retained draft');}
 finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete(globalThis as any).navigator;}
});
