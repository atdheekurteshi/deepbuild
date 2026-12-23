import { createProviderSignal, readProviderJson, ProviderResponseTooLarge } from "./readProviderJson";
import { reportProviderOutcome } from "./providerDiagnostics";
import { normalizeProviderJobs } from "./normalizeProviderJobs";

export async function fetchAshbyJobs(organizationId: string, signal?: AbortSignal) {
  const requestSignal = createProviderSignal(signal);
  let parsing = false;
  try {
    const response = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${organizationId}`, { signal: requestSignal });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      reportProviderOutcome("ashby", "http_error");
      return [];
    }
    parsing = true;
    const data = await readProviderJson(response, requestSignal);
    parsing = false;
    
    return normalizeProviderJobs(data?.jobs, organizationId, "ashby", job => ({
      id: job.id,
      company: organizationId,
      title: job.title,
      location: job.location,
      description: job.jobDescriptionHtml,
      applyUrl: job.jobBoardUrl,
      datePosted: job.publishedAt,
      applyLinkQuality: "direct_company_apply"
    }));
  } catch (error) {
    const aborted = signal?.aborted || (error instanceof Error && error.name === "AbortError");
    const timedOut = requestSignal.aborted && requestSignal.reason?.name === "TimeoutError";
    reportProviderOutcome("ashby", timedOut ? "timeout" : error instanceof ProviderResponseTooLarge
      ? "response_too_large" : aborted ? "aborted" : parsing ? "parse_error" : "request_error");
    return [];
  }
}
