import { AsyncLocalStorage } from 'node:async_hooks';

export type ProviderName = 'greenhouse' | 'lever' | 'ashby';
export type ProviderOutcome = 'ok' | 'invalid_entries' | 'invalid_payload' |
  'http_error' | 'parse_error' | 'request_error' | 'aborted' | 'timeout' | 'response_too_large';

export const PROVIDER_SUMMARY_HEADER = 'X-Job-Source-Summary';
export type Counters = { attempted: number; successful: number; failed: number; skipped: number };
const scope = new AsyncLocalStorage<Counters>();

export async function collectProviderDiagnostics<T>(run: () => Promise<T>) {
  const counts: Counters = { attempted: 0, successful: 0, failed: 0, skipped: 0 };
  const result = await scope.run(counts, run);
  return { result, counts, summary: summarize(counts) };
}

function summarize(counts: Counters) {
  return {
    coverage: 'greenhouse_lever_ashby',
    status: counts.attempted === 0 ? 'not_attempted' :
      counts.failed === counts.attempted ? 'unavailable' :
      counts.failed > 0 || counts.skipped > 0 ? 'partial' : 'ok',
    ...counts,
  };
}

/** Counts a download that was made earlier, or for someone else, in the current search. */
export function addProviderCounts(counts: Counters): void {
  const current = scope.getStore();
  if (!current) return;
  for (const key of Object.keys(counts) as (keyof Counters)[]) current[key] += counts[key];
}

/** Fixed fields only: no organization IDs, URLs, listing payloads or raw errors. */
export function reportProviderOutcome(
  provider: ProviderName, outcome: ProviderOutcome,
  counts?: { received: number; accepted: number; skipped: number },
): void {
  const current = scope.getStore();
  if (current) {
    current.attempted++;
    if (outcome === 'ok' || outcome === 'invalid_entries') current.successful++;
    else current.failed++;
    if (counts) current.skipped += counts.skipped;
  }
  const event = { event: 'job_source_result', provider, outcome };
  const diagnostic = counts ? {
    ...event, received: counts.received, accepted: counts.accepted, skipped: counts.skipped,
  } : event;
  // Diagnostics must not change the jobs returned if a logging sink fails.
  try { console.info(diagnostic); } catch { /* best effort local diagnostics */ }
}
