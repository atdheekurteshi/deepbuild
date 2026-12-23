import {useEffect,useRef,useState} from 'react';
import {auth} from './firebase';
import {hasProcessingConsent,PROCESSING_CONSENT_ERROR} from './processingConsent';
import {onAuthStateChanged} from 'firebase/auth';
import {createArtifactOperation,ARTIFACT_CANCELLED} from './artifactOperation';
export function useArtifact(type:string,profile:any,job:any,request:(init:RequestInit)=>Promise<Response>){
 const [data,setData]=useState<any>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const operation=useRef(createArtifactOperation());
 const mounted=useRef(true),controls=useRef<object|null>(null),renderedControls={};
 controls.current=renderedControls;
 const renderedUid=auth.currentUser?.uid;
 const ownsControls=()=>mounted.current&&controls.current===renderedControls&&!!renderedUid&&auth.currentUser?.uid===renderedUid&&profile?.userId===renderedUid;
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;controls.current=null;};},[]);
 useEffect(()=>{let live=true;const uid=auth.currentUser?.uid;const current=()=>live&&mounted.current&&!!uid&&auth.currentUser?.uid===uid;
  setData(null);setError('');setLoading(true);
  if(!uid||profile?.userId!==uid){setLoading(false);setError('Sign in and reload your profile before using this tool.');return;}
  if(!hasProcessingConsent(profile)){setLoading(false);setError(PROCESSING_CONSENT_ERROR);return;}
  const unsubscribe=onAuthStateChanged(auth,user=>{if(!live||!mounted.current)return;if(user?.uid!==uid){operation.current.cancel();setData(null);setLoading(false);setError('Account changed. Close this tool and reload your profile.');}},()=>{if(!live||!mounted.current)return;operation.current.cancel();setData(null);setLoading(false);setError('Your session could not be verified. Close this tool and sign in again.');});
  void operation.current.run(signal=>request({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,profile,job}),signal}),current,value=>setData({value,profile,job,uid,type,request}),setError,()=>setLoading(false));
  return()=>{live=false;unsubscribe();operation.current.cancel();};
 },[type,profile,job,attempt,request]);
 return{data:data?.type===type&&data?.request===request&&data?.profile===profile&&data?.job===job&&data?.uid===auth.currentUser?.uid?data.value:null,loading,error,retry:()=>{if(!ownsControls()||loading)return;controls.current=null;setAttempt(v=>v+1);},cancel:()=>{if(!ownsControls()||!loading)return;controls.current=null;operation.current.cancel();setData(null);setLoading(false);setError(ARTIFACT_CANCELLED);}};
}
