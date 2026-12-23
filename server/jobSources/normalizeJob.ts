import { JobPosting } from "../../src/types";
import crypto from "crypto";

/** Results are only accepted with one of these three types (see validListing in rankedResults). */
const SOURCE_TYPES: Record<string, JobPosting["sourceType"]> = {
  greenhouse: "ats", lever: "ats", ashby: "ats", ats: "ats", manual: "manual",
};

export function normalizeJob(raw: any, source: string, sourceType: string): JobPosting {
  // Use a stable hash of the applyUrl if no externalId is provided to avoid duplicate entries with different IDs
  // Ids become Firestore document ids, so one that contains a URL or a slash is hashed as well.
  const sourceId = raw.id ? `${source}_${raw.id}` : "";
  const idHash = /^[a-zA-Z0-9_-]{1,80}$/.test(sourceId)
    ? sourceId
    : crypto.createHash('md5').update(sourceId || raw.applyUrl || raw.title + raw.company).digest('hex');

  return {
    id: idHash,
    source: source,
    sourceType: SOURCE_TYPES[sourceType] || "direct_page",
    externalId: raw.id?.toString() || "",
    company: raw.company || "Unknown Company",
    title: raw.title || "Untitled Position",
    location: raw.location || "Remote",
    country: raw.country || "DACH",
    remoteType: raw.remoteType || "hybrid",
    employmentType: raw.employmentType || "full-time",
    salaryText: raw.salaryText || "",
    datePosted: raw.datePosted || new Date().toISOString(),
    validThrough: raw.validThrough || "",
    description: raw.description || "",
    requirements: raw.requirements || [],
    applyUrl: raw.applyUrl || "",
    canonicalUrl: raw.canonicalUrl || raw.applyUrl || "",
    sourceUrl: raw.sourceUrl || "",
    applyLinkQuality: raw.applyLinkQuality || "direct_company_apply",
    fetchedAt: new Date().toISOString(),
    status: "active",
    curationStatus: "pending",
    sourceTrustLevel: raw.sourceTrustLevel || "medium"
  };
}
