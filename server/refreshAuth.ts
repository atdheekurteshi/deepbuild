import type {RequestHandler} from 'express';

/** Inject the SDK verifier so rejection paths can run without Firebase/network. */
export function requireRefreshOwner(verify:(token:string)=>Promise<{uid:string}>):RequestHandler {
 return async(req,res,next)=>{
  const header=req.headers.authorization;
  const token=typeof header==='string' && /^Bearer [^\s]{1,8192}$/i.test(header)?header.slice(7):null;
  if(!token)return res.status(401).json({error:'Sign in to refresh your saved job results.'});
  let uid:string;
  try {
   const identity=await verify(token);uid=identity.uid;
   if(typeof uid!=='string' || !uid || uid.length>128 || /[\s/\u0000-\u001f]/.test(uid))throw Error('Invalid identity');
  }catch{return res.status(401).json({error:'Your session could not be verified. Sign in again to refresh results.'});}
  const body=req.body;
  if(!body || typeof body!=='object' || Array.isArray(body))return res.status(400).json({error:'A candidate profile is required.'});
  if((body.userId!==undefined && body.userId!==uid) || (body.profile?.userId!==undefined && body.profile.userId!==uid))return res.status(403).json({error:'This profile belongs to another account. Reload your own profile.'});
  if(!body.profile || typeof body.profile!=='object' || Array.isArray(body.profile))return res.status(400).json({error:'A candidate profile is required.'});
  // All downstream cache queries and persistence use the verified identity.
  req.body={...body,userId:uid,profile:{...body.profile,userId:uid}};
  res.setHeader('Cache-Control','no-store');
  next();
 };
}

/** Puts the verified user id in `res.locals.uid`, for requests that carry no profile. */
export function requireSignedIn(verify:(token:string)=>Promise<{uid:string}>):RequestHandler {
 return async(req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  const token=/^Bearer ([^\s]{1,8192})$/i.exec(req.headers.authorization??'')?.[1];
  try{
   if(!token)throw Error('Missing token');
   res.locals.uid=(await verify(token)).uid;
  }catch{return res.status(401).json({error:'Your session could not be verified. Sign in again and retry.'});}
  next();
 };
}
