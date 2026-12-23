import express from "express";

/** Stands in for Gemini and for company career pages, so tests need no network. */
const app = express();
app.use(express.json({ limit: "5mb" }));

const jobPage = (job: object, body = "") =>
  `<html><head><script type="application/ld+json">${JSON.stringify(job)}</script></head><body>${body}</body></html>`;

const posting = (title: string, company: string, extra: object = {}) => ({
  "@context": "https://schema.org",
  "@type": "JobPosting",
  title,
  hiringOrganization: { "@type": "Organization", name: company },
  jobLocation: { address: { addressLocality: "Vienna", addressCountry: "AT" } },
  description: "<p>Build products with TypeScript and React, which you will own under a small team.</p>",
  employmentType: "FULL_TIME",
  datePosted: new Date().toISOString(),
  ...extra,
});

app.get("/health", (_req, res) => { res.send("ok"); });

app.get("/careers", (_req, res) => {
  res.send(jobPage([1, 2, 3, 4, 5].map(n =>
    posting(`Software Engineer ${n}`, "Alpen Software", { url: `http://127.0.0.1:4010/careers/${n}` }))));
});

app.get("/jobs/structured", (_req, res) => {
  res.send(jobPage({ "@graph": [posting("Senior React Engineer", "Donau Labs")] }));
});

app.get("/jobs/plain", (_req, res) => {
  res.send(`<html><head><title>Join us</title></head><body><h1>Product Engineer</h1><p>${"Bergblick is hiring in Vienna. ".repeat(12)}</p></body></html>`);
});

app.get("/jobs/blocked", (_req, res) => { res.status(403).send("Forbidden"); });

app.post(/generateContent/, (req, res) => {
  const prompt = JSON.stringify(req.body);
  let answer: unknown = [];
  if (prompt.includes("present in this CV")) {
    answer = {
      fullName: "Alex Example", email: "alex@example.com", seniority: "senior",
      skills: ["TypeScript", "React"], languages: ["English"], locationPreference: "Vienna",
      experience: [], parsingConfidence: 0.9,
    };
  } else if (prompt.includes("copied from a web page")) {
    answer = prompt.includes("Bergblick")
      ? { title: "Product Engineer", company: "Bergblick", location: "Vienna", country: "Austria", description: "React and TypeScript", remoteType: "hybrid" }
      : {};
  }
  res.json({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(answer) }] } }] });
});

app.listen(4010, "127.0.0.1");
