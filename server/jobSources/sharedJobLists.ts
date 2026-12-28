import type { JobPosting } from "../../src/types";
import { addProviderCounts, collectProviderDiagnostics, type Counters } from "./providerDiagnostics";

const KEEP_MS = 15 * 60 * 1000;
// A page that failed or had no jobs is tried again soon, but not by every visitor at once.
const RETRY_MS = 30 * 1000;

type JobList = { jobs: JobPosting[]; counts: Counters };

/**
 * Downloads each company's job list once and shares it with everyone who searches in the
 * next 15 minutes. People who search during the download wait for the same one.
 */
export function createSharedJobLists(now: () => number = Date.now) {
  const lists = new Map<string, { list: Promise<JobList>; until: number }>();
  return async (key: string, download: () => Promise<JobPosting[]>): Promise<JobPosting[]> => {
    let entry = lists.get(key);
    if (!entry || now() >= entry.until) {
      const started = { list: collectProviderDiagnostics(download).then(({ result, counts }) => ({ jobs: result, counts })), until: Infinity };
      lists.set(key, started);
      started.list.then(
        ({ jobs, counts }) => { started.until = now() + (jobs.length && !counts.failed ? KEEP_MS : RETRY_MS); },
        () => { if (lists.get(key) === started) lists.delete(key); },
      );
      entry = started;
    }
    const { jobs, counts } = await entry.list;
    addProviderCounts(counts);
    return jobs;
  };
}
