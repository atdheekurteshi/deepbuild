import React,{useEffect,useRef,useState} from 'react';
import {createConfirmedClipboard,type CopyState} from '../lib/confirmedClipboard';
export function CopyFeedback({state}:{state:CopyState}){return state.kind==='idle'?null:<p role={state.kind==='error'?'alert':'status'} className={state.kind==='error'?'text-xs text-red-800':'text-xs text-gray-700'}>{state.message}</p>;}
const alwaysCurrent=()=>true;
export function CopyTextButton({text,label='Copy',isCurrent=alwaysCurrent}:{text:string;label?:string;isCurrent?:()=>boolean}){
 const op=useRef(createConfirmedClipboard()),mounted=useRef(true),latest=useRef({text,isCurrent});latest.current={text,isCurrent};
 const viewRef=useRef({text,isCurrent});
 if(viewRef.current.text!==text||viewRef.current.isCurrent!==isCurrent)viewRef.current={text,isCurrent};
 const view=viewRef.current;
 const[receipt,setReceipt]=useState<{text:string;view:typeof view;state:CopyState}>({text,view,state:{kind:'idle',message:''}});
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;op.current.invalidate();};},[]);
 useEffect(()=>{op.current.invalidate();setReceipt({text,view,state:{kind:'idle',message:''}});},[view]);
 const current=()=>mounted.current&&viewRef.current===view&&latest.current.text===text&&isCurrent()&&latest.current.isCurrent();
 const state=receipt.view===view&&receipt.text===text&&isCurrent()?receipt.state:{kind:'idle',message:''} as CopyState;
 const copy=()=>{const writer=async(value:string)=>{if(typeof navigator==='undefined'||!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(value);};void op.current.copy(text,writer,current,state=>{if(current())setReceipt({text,view,state});});};
 return <div className="inline-flex flex-col items-start gap-1"><button type="button" disabled={!text?.trim()||!isCurrent()||state.kind==='pending'} onClick={copy} className="min-h-11 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold disabled:opacity-50">{state.kind==='pending'?'Copying…':label}</button><CopyFeedback state={state}/></div>;
}
