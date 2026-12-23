import type {RankedListing} from './rankedResults';

/** A scan returns only what it just found. Jobs the user saved, tracks or added stay listed. */
export function keepTrackedResults(previous: RankedListing[], scanned: RankedListing[]): RankedListing[] {
  const scannedIds = new Set(scanned.map(job => job.id));
  const kept = previous.filter(job => job.matchData.status !== 'new' && !scannedIds.has(job.id));
  return [...scanned, ...kept].sort((a, b) => b.matchData.score - a.matchData.score || a.id.localeCompare(b.id));
}
