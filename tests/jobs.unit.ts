import { expect, test } from "@playwright/test";
import { reserveWithGuestShare } from "../server/guestBudget";
import dns from "dns";
import { extractPageText, extractStructuredJob, processManualJobUrl } from "../server/jobSources/manualSources";
import { scoreJobMatch } from "../server/jobSources/matchingEngine";
import { normalizeJob } from "../server/jobSources/normalizeJob";
import { fetchPublicPage, isPublicAddress, parsePublicUrl } from "../server/jobSources/safeFetch";
import { validateRankedResults, validListing } from "../src/lib/rankedResults";
import { keepTrackedResults } from "../src/lib/keepTrackedResults";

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

test("a new scan keeps tracked jobs and drops untouched ones", () => {
  const job = (id: string, status: string, score: number) => ({ id, matchData: { status, score } }) as any;
  const kept = keepTrackedResults(
    [job("applied", "applied", 90), job("old", "new", 80), job("both", "saved", 10)],
    [job("both", "saved", 50), job("fresh", "new", 60)],
  );
  expect(kept.map(j => [j.id, j.matchData.score])).toEqual([["applied", 90], ["fresh", 60], ["both", 50]]);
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

test("jobs from every source pass the check that guards saved results", () => {
  const profile: any = { userId: "u", skills: ["React"], languages: ["English"], seniority: "mid", preferredTitles: [] };
  for (const source of ["greenhouse", "lever", "ashby", "structured_data", "direct_page", "manual"]) {
    const job = normalizeJob({ id: 1, title: "Engineer", company: "ACME", applyUrl: "https://a.at/1" }, "acme", source);
    expect(validateRankedResults([{ ...job, matchData: scoreJobMatch(profile, job) }], "u"), source).toHaveLength(1);
    // Jobs saved by earlier versions stored the source name itself.
    expect(validListing({ ...job, sourceType: source }), source).toBe(true);
  }
});

test("job ids are always safe to use as document ids", () => {
  const id = (raw: object) => normalizeJob({ company: "A", title: "B", ...raw }, "StructuredData", "structured_data").id;
  expect(id({ id: "https://a.at/jobs/1" })).toMatch(/^[a-f0-9]{32}$/);
  expect(id({ id: "https://a.at/jobs/1" })).not.toBe(id({ id: "https://a.at/jobs/2" }));
  expect(id({ id: 42 })).toBe("StructuredData_42");
});

test("page text leaves out scripts and menus, and extreme nesting is refused quickly", () => {
  expect(extractPageText("<title>Jobs</title><nav>Menu</nav><ul><li>Baker &amp; Cook<li>Vienna</ul><script>hidden()</script>"))
    .toBe("Jobs Baker & Cook Vienna");
  const started = Date.now();
  expect(() => extractPageText("<div>".repeat(500_000))).toThrow("nested too deeply");
  expect(Date.now() - started).toBeLessThan(1000);
});

test("guests can only use half of a daily total", async () => {
  const pools: Record<string, number> = { guests: 0, everyone: 0 };
  const pool = (name: string) => async (_uid: string, limits: { global: number }) => {
    if (pools[name] >= limits.global) return false;
    pools[name]++;
    return true;
  };
  const reserve = reserveWithGuestShare(async uid => uid.startsWith("guest"), pool("guests"), pool("everyone"));
  const limits = { user: 20, global: 4 };
  const results = [];
  for (const uid of ["guest1", "guest2", "guest3", "user1", "user2", "user3"]) results.push(await reserve(uid, limits));
  expect(results).toEqual([true, true, false, true, true, false]);
});
