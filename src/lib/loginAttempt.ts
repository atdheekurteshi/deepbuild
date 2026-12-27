export const LOGIN_ERROR='Google sign-in was not completed. You remain signed out. Please try again.';
export const GUEST_LOGIN_ERROR="We couldn't start a guest session. Please try again, or sign in with Google.";
const validReceipt=(value:any)=>!!value&&typeof value.uid==='string'&&!!value.uid.trim()&&value.uid.length<=128&&typeof value.getIdToken==='function';
export function verifiedLoginReceipt(value:any){return validReceipt(value)&&value.isAnonymous!==true;}
export function verifiedGuestReceipt(value:any){return validReceipt(value)&&value.isAnonymous===true;}
// Popup completion never publishes an account; the SDK auth observer owns it.
export function createLoginAttempt(start:()=>Promise<unknown>,events:{busy:(v:boolean)=>void;error:(v:string|null)=>void},verified:(value:any)=>boolean=verifiedLoginReceipt,message=LOGIN_ERROR){
 let owner:symbol|null=null;
 return {
  async run(){if(owner)return false;const attempt=Symbol();owner=attempt;events.busy(true);events.error(null);
   try{const receipt=await start();if(owner!==attempt)return false;if(!verified(receipt))throw Error('Unverified sign-in receipt');return true;}
   catch{if(owner===attempt)events.error(message);return false;}
   finally{if(owner===attempt){owner=null;events.busy(false);}}
  },
  invalidate(){owner=null;},
 };
}
