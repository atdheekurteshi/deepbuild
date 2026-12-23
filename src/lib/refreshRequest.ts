import {requireProcessingConsent} from './processingConsent';
type Session={uid:string;getIdToken?:()=>Promise<string>};
/** Capture identity, obtain its SDK token, then recheck account before sending. */
export async function refreshRequest(session:Session,profile:unknown,isCurrent:()=>boolean):Promise<RequestInit> {
 if(typeof session.getIdToken!=='function')throw Error('Sign in with Google to refresh saved job results. Guest mode cannot access saved results.');
 requireProcessingConsent(profile);
 let token:string;try{token=await session.getIdToken();}catch{throw Error('Your session could not be verified. Sign in again to refresh results.');}
 if(!isCurrent())throw Error('Account changed. Reload your profile before refreshing.');
 requireProcessingConsent(profile);
 if(!token || token.length>8192 || /\s/.test(token))throw Error('Your session could not be verified. Sign in again to refresh results.');
 return {method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({profile,userId:session.uid,force:true})};
}
