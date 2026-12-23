import { reportProviderOutcome, type ProviderName } from './providerDiagnostics';
import { normalizeJob } from './normalizeJob';
import type { JobPosting } from '../../src/types';

type Draft = {
  id?: unknown;
  title?: unknown;
  applyUrl?: unknown;
  description?: unknown;
  location?: unknown;
  datePosted?: unknown;
  [key: string]: unknown;
};

function validDraft(job: Draft): boolean {
  if (typeof job.title !== 'string' || !job.title.trim() ||
      typeof job.applyUrl !== 'string' || !job.applyUrl.trim()) return false;
  if (job.id !== undefined && job.id !== null &&
      !(typeof job.id === 'string' && job.id.trim()) &&
      !(typeof job.id === 'number' && Number.isFinite(job.id))) return false;
  for (const value of [job.description, job.location]) {
    if (value !== undefined && value !== null && typeof value !== 'string') return false;
  }
  if (job.datePosted !== undefined && job.datePosted !== null && job.datePosted !== '' &&
      (typeof job.datePosted !== 'string' || !Number.isFinite(Date.parse(job.datePosted)))) return false;
  try {
    const url = new URL(job.applyUrl);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

/** Provider boundary only: a bad listing must not discard its valid neighbors. */
export function normalizeProviderJobs(
  entries: unknown, source: string, sourceType: ProviderName,
  project: (entry: Record<string, any>) => Draft,
): JobPosting[] {
  if (!Array.isArray(entries)) {
    reportProviderOutcome(sourceType, 'invalid_payload');
    return [];
  }
  const jobs: JobPosting[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    try {
      const draft = project(entry);
      if (validDraft(draft)) jobs.push(normalizeJob(draft, source, sourceType));
    } catch {
      // Dates and nested provider fields can be malformed independently.
      // Do not log raw listing payloads or abort the rest of the provider batch.
    }
  }
  reportProviderOutcome(sourceType, jobs.length === entries.length ? 'ok' : 'invalid_entries', {
    received: entries.length, accepted: jobs.length, skipped: entries.length - jobs.length,
  });
  return jobs;
}
