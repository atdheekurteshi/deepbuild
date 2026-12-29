import type {JobPosting,JobMatch} from '../types';
export type RankedListing=JobPosting & {matchData:JobMatch};
const record=(v:unknown):v is Record<string,any> => !!v && typeof v==='object' && !Array.isArray(v);
const str=(v:unknown,max=2000,required=false)=>typeof v==='string' && v.length<=max && (!required || !!v.trim());
const score=(v:unknown)=>typeof v==='number' && Number.isFinite(v) && v>=0 && v<=100;
const texts=(v:unknown,max=100)=>Array.isArray(v) && v.length<=max && v.every(x=>str(x,4000));
export function validApplyUrl(v:unknown) {
 if(!str(v,4000,true) || /[\u0000-\u0020]/.test(v as string))return false;
 try{const u=new URL(v as string);return ['https:','http:'].includes(u.protocol) && !!u.hostname && !u.username && !u.password;}catch{return false;}
}
export function validListing(v:unknown):v is JobPosting {
 if(!record(v) || !str(v.id,500,true) || ['title','company','location','source'].some(k=>!str(v[k],2000,true)) || !str(v.description,100000) || !validApplyUrl(v.applyUrl))return false;
 if(!str(v.datePosted,100) || (v.datePosted && !Number.isFinite(Date.parse(v.datePosted))))return false;
 for(const k of ['sourceType','status','sourceTrustLevel','applyLinkQuality']) {
  // The last four source names are in jobs saved before normalizeJob mapped them.
  const allowed={sourceType:['ats','direct_page','manual','greenhouse','lever','ashby','structured_data'],status:['active','expired','unknown'],sourceTrustLevel:['high','medium','low'],applyLinkQuality:['direct_company_apply','company_job_page','structured_data_apply','board_fallback','unknown']}[k];
  if(v[k]!==undefined && !allowed.includes(v[k]))return false;
 }
 if(v.requirements!==undefined && !texts(v.requirements))return false;
 for(const k of ['country','remoteType','employmentType','salaryText','validThrough','fetchedAt','canonicalUrl','sourceUrl'])if(v[k]!==undefined && !str(v[k],4000))return false;
 return true;
}
export function validSavedMatch(v:unknown,userId?:string):v is JobMatch {
 if(!record(v) || !str(v.userId,500,true) || (userId!==undefined && v.userId!==userId) || !str(v.jobId,500,true) || !score(v.score) || !str(v.explanation,20000) || !texts(v.reasons) || !texts(v.risks))return false;
 if(!['new','saved','applied','follow_up_needed','interview_scheduled','rejected','offer','archived','dismissed','skipped'].includes(v.status) || !['apply now','maybe apply','skip'].includes(v.recommendedAction))return false;
 if(!record(v.breakdown) || Object.keys(v.breakdown).length===0 || Object.keys(v.breakdown).length>20 || Object.values(v.breakdown).some(x=>!score(x)))return false;
 if(v.manualScore!==undefined && !score(v.manualScore))return false;
 for(const k of ['id','appliedAt','cvVersionUsed','coverLetterUsed','followUpDate','interviewDate','outcome','notes','adminNote','createdAt'])if(v[k]!==undefined && !str(v[k],20000))return false;
 if(v.curationStatus!==undefined && !['pending','approved','rejected'].includes(v.curationStatus))return false;
 return true;
}
export function validateRankedResults(value:unknown,userId?:string,maxRecords=500):RankedListing[] {
 if(![500,2000].includes(maxRecords) || !Array.isArray(value) || value.length>maxRecords)throw new Error("We couldn't read the search results. Please try again.");
 const ids=new Set<string>();
 for(const item of value) {
  if(!validListing(item) || !validSavedMatch((item as any).matchData,userId) || (item as any).matchData.jobId!==item.id || ids.has(item.id))throw new Error("We couldn't read the search results. Please try again.");
  ids.add(item.id);
 }
 return [...value].sort((a,b)=>b.matchData.score-a.matchData.score || a.id.localeCompare(b.id));
}

/** Legacy saves used null for absent optional dates/notes; leave stored bytes alone. */
export function readSavedMatch(value:unknown,userId?:string):JobMatch|null {
 if(!record(value))return null;
 const cleaned={...value};
 for(const key of ['id','appliedAt','cvVersionUsed','coverLetterUsed','followUpDate','interviewDate','outcome','notes','adminNote','createdAt'])if(cleaned[key]===null)delete cleaned[key];
 return validSavedMatch(cleaned,userId)?cleaned as JobMatch:null;
}
