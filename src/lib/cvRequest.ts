import type {CvOperation} from './cvOperation';
export async function cvRequestHeaders(session:{uid:string;getIdToken?:()=>Promise<string>}|null,operation:CvOperation,current:()=>boolean){
 operation.check();if(!session?.uid||typeof session.getIdToken!=='function')throw Error('Sign in first. Your text is still here.');
 let token:string;try{token=await session.getIdToken();}catch{operation.check();throw Error('Please sign in again. Your text is still here.');}
 operation.check();if(!current())throw Error('You switched accounts. Reload the page and add your CV again.');
 if(!token||token.length>8192||/\s/.test(token))throw Error('Please sign in again. Your text is still here.');
 return {Authorization:'Bearer '+token,'X-CV-User-Id':encodeURIComponent(session.uid)};
}
