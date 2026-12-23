export const LOGIN_ERROR='Google sign-in was not completed. You remain signed out. Please try again.';
export function verifiedLoginReceipt(value:any){return !!value&&typeof value.uid==='string'&&!!value.uid.trim()&&value.uid.length<=128&&value.isAnonymous!==true&&typeof value.getIdToken==='function';}
// Popup completion never publishes an account; the SDK auth observer owns it.
export function createLoginAttempt(start:()=>Promise<unknown>,events:{busy:(v:boolean)=>void;error:(v:string|null)=>void}){
 let owner:symbol|null=null;
 return {
  async run(){if(owner)return false;const attempt=Symbol();owner=attempt;events.busy(true);events.error(null);
   try{const receipt=await start();if(owner!==attempt)return false;if(!verifiedLoginReceipt(receipt))throw Error('Unverified sign-in receipt');return true;}
   catch{if(owner===attempt)events.error(LOGIN_ERROR);return false;}
   finally{if(owner===attempt){owner=null;events.busy(false);}}
  },
  invalidate(){owner=null;},
 };
}
