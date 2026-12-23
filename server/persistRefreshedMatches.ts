import type {Firestore} from 'firebase-admin/firestore';
import {validateRankedResults,readSavedMatch,type RankedListing} from '../src/lib/rankedResults';
const preserved=['status','appliedAt','cvVersionUsed','coverLetterUsed','followUpDate','interviewDate','outcome','notes','manualScore','adminNote','curationStatus'] as const;
export function mergeRefreshedMatch(fresh:RankedListing,previous:unknown,userId:string):RankedListing {
 if(previous===undefined)return fresh;
 const saved=readSavedMatch(previous,userId);
 if(!saved || saved.jobId!==fresh.id)throw Error('Saved application data could not be verified. Refresh has not changed your saved results.');
 const matchData={...fresh.matchData};
 for(const key of preserved)if(saved[key]!==undefined)(matchData as any)[key]=saved[key];
 return {...fresh,matchData};
}
/** Reads all saved matches before writing; Firestore retries conflicting reads. */
export async function persistRefreshedMatches(db:Firestore,userId:string,input:unknown):Promise<RankedListing[]> {
 const fresh=validateRankedResults(input,userId);
 if(fresh.length>40 || !userId || /[\/\u0000-\u001f]/.test(userId) || fresh.some(m=>/[\/\u0000-\u001f]/.test(m.id) || Buffer.byteLength(`${userId}_${m.id}`)>1500))throw Error('Refresh identity could not be verified.');
 if(!fresh.length)return [];
 const refs=fresh.map(m=>db.collection('matches').doc(`${userId}_${m.id}`));
 return db.runTransaction(async tx=>{
  const existing=await tx.getAll(...refs);
  const merged=validateRankedResults(fresh.map((m,i)=>mergeRefreshedMatch(m,existing[i].exists?existing[i].data():undefined,userId)),userId);
  // Both returned rankings and all their listing documents commit together.
  for(const item of merged){
   tx.set(db.collection('jobs').doc(item.id),{...item,matchData:null},{merge:true});
   tx.set(db.collection('matches').doc(`${userId}_${item.id}`),item.matchData,{merge:true});
  }
  return merged;
 });
}
