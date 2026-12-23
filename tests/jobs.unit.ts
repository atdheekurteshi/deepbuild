import { expect, test } from "@playwright/test";
import dns from "dns";
import { extractStructuredJob, processManualJobUrl } from "../server/jobSources/manualSources";
import { scoreJobMatch } from "../server/jobSources/matchingEngine";
import { keepUserProgress } from "../server/jobSources/mergeMatches";
import { normalizeJob } from "../server/jobSources/normalizeJob";
import { fetchPublicPage, isPublicAddress, parsePublicUrl } from "../server/jobSources/safeFetch";

test.beforeEach(() => {
  delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
});

test("links to private networks are refused", () => {
  for (const url of [
    "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://169.254.169.254/latest/meta-data",
    "http://10.0.0.5/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://[fd00::1]/",
    "http://localhost/", "http://metadata/", "https://example.com:8080/", "https://user:pw@example.com/",
    "file:///etc/passwd", "javascript:alert(1)", "", null, { url: "x" },
  ]) {
    expect(() => parsePublicUrl(url), String(url)).toThrow(/doesn't look like a link/);
  }
  expect(parsePublicUrl("example.com/job").href).toBe("https://example.com/job");
});

test("a public name that resolves to a private address is refused", async () => {
  const realLookup = dns.lookup;
  (dns as any).lookup = (_host: string, _options: unknown, callback: Function) =>
    callback(null, [{ address: "8.8.8.8", family: 4 }, { address: "127.0.0.1", family: 4 }]);
  try {
    await expect(fetchPublicPage(parsePublicUrl("http://jobs.example.com/"))).rejects.toThrow(/doesn't look like a link/);
    // Typed details must not turn the refusal into a saved job either.
    await expect(processManualJobUrl("http://jobs.example.com/", "u1", { title: "T", company: "C" }))
      .rejects.toThrow(/doesn't look like a link/);
  } finally {
    dns.lookup = realLookup;
  }
});

test("public and private addresses are told apart", () => {
  for (const ip of ["8.8.8.8", "2606:4700:4700::1111"]) expect(isPublicAddress(ip), ip).toBe(true);
  for (const ip of ["192.168.1.1", "172.20.0.1", "100.64.0.1", "fe80::1", "::", "2002:7f00:1::", "nope"]) {
    expect(isPublicAddress(ip), ip).toBe(false);
  }
});

test("structured job data is read, and broken data is ignored", () => {
  const html = `
    <script type="application/ld+json">{ not json</script>
    <script type="application/ld+json">${JSON.stringify({
      "@graph": [{ "@type": "WebPage" }, {
        "@type": ["JobPosting"], title: " Dev ", hiringOrganization: { name: "ACME" },
        jobLocation: [{ address: { addressLocality: "Graz", addressCountry: "AT" } }],
        description: "<ul><li>React</li><li>Node</li></ul>",
        employmentType: ["PART_TIME", "FULL_TIME"], jobLocationType: "TELECOMMUTE",
        baseSalary: { currency: "EUR", value: { minValue: 50000, maxValue: 60000, unitText: "YEAR" } },
        datePosted: "garbage",
      }],
    })}</script>`;
  expect(extractStructuredJob(html)).toMatchObject({
    title: "Dev", company: "ACME", location: "Graz", country: "Austria", description: "React Node",
    employmentType: "full-time", remoteType: "remote", salaryText: "EUR 50000 - 60000 per year",
    datePosted: undefined,
  });
  expect(extractStructuredJob("<p>Nothing here</p>")).toEqual({});
});

test("a new scan keeps what the user recorded", () => {
  const fresh = { score: 70, status: "new", curationStatus: "pending", createdAt: "now" };
  expect(keepUserProgress(fresh, undefined)).toEqual(fresh);
  expect(keepUserProgress(fresh, { score: 50, status: "applied", notes: "Called", curationStatus: "approved", createdAt: "before" }))
    .toEqual({ score: 70, status: "applied", notes: "Called", curationStatus: "approved", createdAt: "before" });
});

test("only German text requires German", () => {
  const profile: any = { userId: "u", skills: ["React"], languages: ["English"], seniority: "mid", preferredTitles: [] };
  const job = (description: string) => normalizeJob({ title: "Engineer", company: "ACME", applyUrl: "https://a.at/1", description }, "x", "manual");
  expect(scoreJobMatch(profile, job("Work with React, which you own under the lead. Die-hard MIT fans welcome.")).score).toBeGreaterThan(0);
  expect(scoreJobMatch(profile, job("Wir suchen dich für das Team und die Entwicklung mit React.")).score).toBe(0);
});

test("a skill named in the title must be in the profile, including C++ and C#", () => {
  const score = (title: string, skills: string[]) => scoreJobMatch(
    { userId: "u", skills, languages: ["English"], seniority: "mid", preferredTitles: [] } as any,
    normalizeJob({ title, company: "ACME", applyUrl: "https://a.at/1" }, "x", "manual"),
  ).score;
  for (const skill of ["C++", "C#", "Java"]) {
    expect(score(`${skill} Developer`, ["React"]), skill).toBe(0);
    expect(score(`${skill} Developer`, [skill]), skill).toBeGreaterThan(0);
  }
  expect(score("JavaScript Developer", ["JavaScript"])).toBeGreaterThan(0);
  expect(score("Accountant", ["Excel"])).toBeGreaterThan(0);
});

test("job ids are always safe to use as document ids", () => {
  const id = (raw: object) => normalizeJob({ company: "A", title: "B", ...raw }, "StructuredData", "structured_data").id;
  expect(id({ id: "https://a.at/jobs/1" })).toMatch(/^[a-f0-9]{32}$/);
  expect(id({ id: "https://a.at/jobs/1" })).not.toBe(id({ id: "https://a.at/jobs/2" }));
  expect(id({ id: 42 })).toBe("StructuredData_42");
});
