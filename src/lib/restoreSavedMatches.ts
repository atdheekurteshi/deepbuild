import type { JobPosting, JobMatch } from '../types';
import {validListing,readSavedMatch} from './rankedResults';

type SavedListing = JobPosting & { matchData: JobMatch };

/** Restore only this account's persisted matches; never invent replacement listings. */
export async function restoreSavedMatches(
  userId: string,
  matches: JobMatch[],
  loadJobs: (ids: string[]) => Promise<JobPosting[]>,
  maxRecords = 500,
): Promise<{ matches: SavedListing[]; warning: string | null }> {
  if(!Array.isArray(matches) || matches.length>maxRecords || ![500,2000].includes(maxRecords))throw new Error('Saved results could not be verified.');
  const candidates=matches.flatMap(match=>{const saved=readSavedMatch(match,userId);return saved?[saved]:[];});
  const counts=new Map<string,number>();for(const match of candidates)counts.set(match.jobId,(counts.get(match.jobId)??0)+1);
  // Ambiguous duplicates are left untouched, rather than picking an arbitrary saved status.
  const owned=candidates.filter(match=>counts.get(match.jobId)===1);
  const ids = [...new Set(owned.map(match => match.jobId))];
  const jobs = new Map<string, JobPosting>();
  for (let index = 0; index < ids.length; index += 30) {
    const requested = ids.slice(index, index + 30);
    // Let read failures reach the caller, rather than treating them as an empty search.
    const loaded=await loadJobs(requested);
    if(!Array.isArray(loaded))throw new Error('Saved listing response could not be verified.');
    const seen=new Set<string>(),duplicates=new Set<string>();
    for(const job of loaded){if(job && seen.has(job.id))duplicates.add(job.id);if(job)seen.add(job.id);}
    for (const job of loaded) {
      if (validListing(job) && requested.includes(job.id) && !duplicates.has(job.id)) jobs.set(job.id, job);
    }
  }
  const restored = owned.flatMap(match => {
    const job = jobs.get(match.jobId);
    return job ? [{ ...job, matchData: match }] : [];
  }).sort((a, b) => b.matchData.score - a.matchData.score || a.id.localeCompare(b.id));
  return {
    matches: restored,
    warning: restored.length < matches.length
      ? 'Some saved results could not be restored. Your saved records have not been changed. Reload saved results to retry; a new search does not repair missing or invalid history.'
      : null,
  };
}
