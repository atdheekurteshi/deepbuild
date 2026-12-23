import { createProviderSignal, readProviderJson, ProviderResponseTooLarge } from "./readProviderJson";
import { reportProviderOutcome } from "./providerDiagnostics";
import { normalizeProviderJobs } from "./normalizeProviderJobs";

export async function fetchLeverJobs(companyId: string, signal?: AbortSignal) {
  const requestSignal = createProviderSignal(signal);
  let parsing = false;
  try {
    const response = await fetch(`https://api.lever.co/v0/postings/${companyId}?mode=json`, { signal: requestSignal });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      reportProviderOutcome("lever", "http_error");
      return [];
    }
    parsing = true;
    const data = await readProviderJson(response, requestSignal);
    parsing = false;
    
    return normalizeProviderJobs(data, companyId, "lever", job => {
      if ((job.description != null && typeof job.description !== "string") ||
          (job.categories != null && (typeof job.categories !== "object" || Array.isArray(job.categories))) ||
          (job.lists != null && (!Array.isArray(job.lists) || job.lists.some((item: any) =>
            !item || typeof item !== "object" || Array.isArray(item) ||
            typeof item.text !== "string" || typeof item.content !== "string"))) ||
          !["string", "number"].includes(typeof job.createdAt) || job.createdAt === "") {
        throw new TypeError("Invalid Lever listing fields");
      }
      return {
        id: job.id,
        company: companyId,
        title: job.text,
        location: job.categories?.location,
        description: (job.description || "") + " " + (job.lists?.map((l: any) => l.text + ": " + l.content).join(" ") || ""),
        applyUrl: job.applyUrl,
        datePosted: new Date(job.createdAt).toISOString(),
        applyLinkQuality: "direct_company_apply"
      };
    });
  } catch (error) {
    const aborted = signal?.aborted || (error instanceof Error && error.name === "AbortError");
    const timedOut = requestSignal.aborted && requestSignal.reason?.name === "TimeoutError";
    reportProviderOutcome("lever", timedOut ? "timeout" : error instanceof ProviderResponseTooLarge
      ? "response_too_large" : aborted ? "aborted" : parsing ? "parse_error" : "request_error");
    return [];
  }
}
