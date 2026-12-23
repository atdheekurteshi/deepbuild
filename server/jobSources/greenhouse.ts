import { createProviderSignal, readProviderJson, ProviderResponseTooLarge } from "./readProviderJson";
import { reportProviderOutcome } from "./providerDiagnostics";
import { normalizeProviderJobs } from "./normalizeProviderJobs";

export async function fetchGreenhouseJobs(boardToken: string, signal?: AbortSignal) {
  const requestSignal = createProviderSignal(signal);
  let parsing = false;
  try {
    const response = await fetch(`https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs?content=true`, { signal: requestSignal });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      reportProviderOutcome("greenhouse", "http_error");
      return [];
    }
    parsing = true;
    const data = await readProviderJson(response, requestSignal);
    parsing = false;
    
    return normalizeProviderJobs(data?.jobs, boardToken, "greenhouse", job => {
      if (job.location != null && (typeof job.location !== "object" || Array.isArray(job.location))) {
        throw new TypeError("Invalid Greenhouse location");
      }
      return {
        id: job.id,
        company: boardToken, // Often companies use their name as token
        title: job.title,
        location: job.location?.name,
        description: job.content,
        applyUrl: job.absolute_url,
        datePosted: job.updated_at,
        applyLinkQuality: "direct_company_apply"
      };
    });
  } catch (error) {
    const aborted = signal?.aborted || (error instanceof Error && error.name === "AbortError");
    const timedOut = requestSignal.aborted && requestSignal.reason?.name === "TimeoutError";
    reportProviderOutcome("greenhouse", timedOut ? "timeout" : error instanceof ProviderResponseTooLarge
      ? "response_too_large" : aborted ? "aborted" : parsing ? "parse_error" : "request_error");
    return [];
  }
}
