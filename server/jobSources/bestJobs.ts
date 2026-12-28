import type { JobMatch, JobPosting, UserProfile } from "../../src/types";
import { validListing } from "../../src/lib/rankedResults";
import { scoreJobMatch } from "./matchingEngine";

/**
 * Scores every job and keeps the best ones. Jobs with the same score take turns between
 * companies, so one long career page can't fill the whole list.
 */
export function findBestJobs(profile: UserProfile, jobs: JobPosting[], count = 40): { job: JobPosting; match: JobMatch }[] {
  const turns = new Map<string, number>();
  return jobs
    // One listing that can't be shown must not fail the whole search.
    .filter(job => validListing(job))
    .map(job => {
      const match = scoreJobMatch(profile, job);
      const group = `${match.score}|${job.company.toLowerCase()}`;
      const turn = turns.get(group) ?? 0;
      turns.set(group, turn + 1);
      return { job, match, turn };
    })
    .sort((a, b) => b.match.score - a.match.score || a.turn - b.turn)
    .slice(0, count)
    .map(({ job, match }) => ({ job, match }));
}
