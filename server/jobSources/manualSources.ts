import * as cheerio from "cheerio";
import crypto from "crypto";
import { normalizeJob } from "./normalizeJob";
import { fetchPublicPage, parsePublicUrl, UserFacingError } from "./safeFetch";
import { JobPosting } from "../../src/types";

export interface JobDetails {
  title?: string;
  company?: string;
  location?: string;
  country?: string;
  description?: string;
  employmentType?: string;
  remoteType?: string;
  salaryText?: string;
  datePosted?: string;
  validThrough?: string;
}

/** Reads job details out of plain page text. Optional: pages without structured data need it. */
export type TextExtractor = (pageText: string) => Promise<JobDetails>;

const COUNTRIES: Record<string, string> = {
  at: "Austria", aut: "Austria", austria: "Austria", "österreich": "Austria",
  de: "Germany", deu: "Germany", germany: "Germany", deutschland: "Germany",
  ch: "Switzerland", che: "Switzerland", switzerland: "Switzerland", schweiz: "Switzerland",
};

const clean = (value: unknown, max = 200): string | undefined => {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  return String(value).replace(/\s+/g, " ").trim().slice(0, max) || undefined;
};

const htmlToText = (html: unknown) => {
  if (typeof html !== "string") return undefined;
  // Tags become spaces first, otherwise "<li>React</li><li>Node</li>" reads "ReactNode".
  return clean(cheerio.load(html.replace(/</g, " <")).text(), 15000);
};

const isoDate = (value: unknown) => {
  const date = new Date(typeof value === "string" ? value : NaN);
  return isNaN(date.getTime()) ? undefined : date.toISOString();
};

const first = (value: any) => (Array.isArray(value) ? value[0] : value);

function findJobPosting(node: any, depth = 0): any {
  if (!node || typeof node !== "object" || depth > 6) return undefined;
  if ([node["@type"]].flat().includes("JobPosting")) return node;
  for (const child of Object.values(node)) {
    const found = findJobPosting(child, depth + 1);
    if (found) return found;
  }
  return undefined;
}

function salaryText(salary: any): string | undefined {
  const value = salary?.value;
  const amount = typeof value === "object" && value
    ? [value.minValue, value.maxValue].filter(Boolean).join(" - ") || value.value
    : value;
  if (!amount) return undefined;
  const unit = clean(value?.unitText)?.toLowerCase();
  return clean([salary.currency, amount, unit && `per ${unit}`].filter(Boolean).join(" "));
}

function employmentType(value: unknown): string | undefined {
  const types = [value].flat().map(t => String(t || "").toLowerCase().replace(/_/g, "-"));
  if (types.includes("full-time")) return "full-time";
  if (types.includes("contractor")) return "freelance";
  if (types.includes("intern")) return "internship";
  return clean(types[0]);
}

/** Reads the schema.org JobPosting data that most career pages embed for search engines. */
export function extractStructuredJob(html: string): JobDetails {
  const $ = cheerio.load(html);
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    let posting: any;
    try {
      posting = findJobPosting(JSON.parse($(script).text()));
    } catch {
      continue;
    }
    if (!posting) continue;
    const address = first(posting.jobLocation)?.address;
    const country = clean(address?.addressCountry?.name || address?.addressCountry);
    return {
      title: clean(posting.title),
      company: clean(posting.hiringOrganization?.name || posting.hiringOrganization),
      location: clean(typeof address === "string" ? address : address?.addressLocality || address?.addressRegion),
      country: country && (COUNTRIES[country.toLowerCase()] || country),
      description: htmlToText(posting.description),
      employmentType: employmentType(posting.employmentType),
      remoteType: posting.jobLocationType === "TELECOMMUTE" ? "remote" : undefined,
      salaryText: salaryText(posting.baseSalary),
      datePosted: isoDate(posting.datePosted),
      validThrough: isoDate(posting.validThrough),
    };
  }
  return {};
}

export function extractPageText(html: string): string {
  const $ = cheerio.load(html.replace(/</g, " <"));
  const title = $("title").first().text();
  $("script, style, noscript, nav, header nav, footer, svg").remove();
  return clean(`${title}\n${$("body").text()}`, 15000) || "";
}

const present = (details: JobDetails): JobDetails =>
  Object.fromEntries(Object.entries(details).filter(([, value]) => value));

/**
 * Turns a job link into a posting. What the user typed always wins, then the
 * page's structured data, then what the extractor reads from its text.
 */
export async function processManualJobUrl(
  input: unknown,
  userId: string,
  typed: JobDetails = {},
  extractFromText?: TextExtractor,
): Promise<JobPosting> {
  const url = parsePublicUrl(input);
  url.hash = "";

  const fromUser = present({
    title: clean(typed.title),
    company: clean(typed.company),
    description: clean(typed.description, 15000),
  });

  let fromPage: JobDetails = {};
  try {
    const html = await fetchPublicPage(url);
    fromPage = present(extractStructuredJob(html));
    const known = { ...fromPage, ...fromUser };
    if (extractFromText && !(known.title && known.company && known.description)) {
      const text = extractPageText(html);
      // Pages rendered entirely in the browser leave almost no text to read.
      if (text.length > 200) {
        const read = await extractFromText(text);
        fromPage = {
          ...present({
            title: clean(read.title),
            company: clean(read.company),
            location: clean(read.location),
            country: clean(read.country),
            description: clean(read.description, 15000),
            employmentType: read.employmentType && employmentType(read.employmentType),
            remoteType: ["remote", "hybrid", "on-site"].find(type => type === read.remoteType),
            salaryText: clean(read.salaryText),
          }),
          ...fromPage,
        };
      }
    }
  } catch (err: any) {
    const cause = err instanceof UserFacingError ? err : err?.cause;
    if (cause instanceof UserFacingError) throw cause;
    // Many job sites block automated readers. The user can still type the details.
    console.warn(`Could not read job page on ${url.hostname}:`, err?.message);
  }

  const details = { ...fromPage, ...fromUser };
  if (!details.title || !details.company) {
    throw new UserFacingError(
      "We couldn't read this page automatically. Add the job title and company, and we'll do the rest.",
      "needs_details",
    );
  }

  const job = normalizeJob({
    ...details,
    location: details.location || (details.remoteType === "remote" ? "Remote" : "See job page"),
    remoteType: details.remoteType || "unknown",
    applyUrl: url.href,
    sourceUrl: url.href,
    applyLinkQuality: "company_job_page",
  }, "Manual", "manual");

  return {
    ...job,
    // Scoped to the user: one person's typed details must never change another person's job.
    id: `manual_${crypto.createHash("sha256").update(`${userId}|${url.href}`).digest("hex").slice(0, 40)}`,
    status: job.validThrough && new Date(job.validThrough) < new Date() ? "expired" : "active",
    curationStatus: "approved",
  };
}
