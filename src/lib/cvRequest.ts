import type {CvOperation} from './cvOperation';
export async function cvRequestHeaders(session:{uid:string;getIdToken?:()=>Promise<string>}|null,operation:CvOperation,current:()=>boolean){
 operation.check();if(!session?.uid||typeof session.getIdToken!=='function')throw Error('Sign in before processing your CV. Your text is kept.');
 let token:string;try{token=await session.getIdToken();}catch{operation.check();throw Error('Your session could not be verified. Sign in again. Your text is kept.');}
 operation.check();if(!current())throw Error('Account changed. Reload your own CV before retrying.');
 if(!token||token.length>8192||/\s/.test(token))throw Error('Your session could not be verified. Sign in again. Your text is kept.');
 return {Authorization:'Bearer '+token,'X-CV-User-Id':encodeURIComponent(session.uid)};
}
