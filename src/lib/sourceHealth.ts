export const SOURCE_SUMMARY_HEADER = 'X-Job-Source-Summary';

/** Treat the header as untrusted; only fixed messages can reach the UI. */
export function sourceHealthWarning(header: string | null): string | null {
  if (!header || header.length > 1024) return null;
  try {
    const value = JSON.parse(header);
    if (!value || value.coverage !== 'greenhouse_lever_ashby') return null;
    const {attempted, successful, failed, skipped, status} = value;
    if (![attempted, successful, failed, skipped].every(n => Number.isSafeInteger(n) && n >= 0) ||
        attempted === 0 || successful + failed !== attempted) return null;
    if (status === 'unavailable' && failed === attempted) {
      return 'Connected job boards could not be checked. Jobs from other sources may still appear. Please try again later.';
    }
    if (status === 'partial' && (failed > 0 || skipped > 0)) {
      return 'Some job boards or listings could not be checked. Your results may be incomplete.';
    }
  } catch { /* Older or malformed response headers must not disrupt results. */ }
  return null;
}
