// Stands in for Gemini and the company job boards, so a load test never touches (or bills) real services.
import http from "node:http";
import { WORLD } from "./world-settings.mjs";

const text = "<p>Build products with TypeScript and React in a small team in Vienna.</p>".repeat(200).slice(0, WORLD.jobTextBytes);
const range = count => Array.from({ length: count }, (_, n) => n + 1);
const greenhouse = board => ({ jobs: range(WORLD.jobsPerBoard).map(n => ({
  id: `${board}-${n}`, title: `Software Engineer ${n}`, location: { name: "Vienna" }, content: text,
  absolute_url: `https://jobs.example.com/${board}/${n}`, updated_at: "2026-12-20T08:00:00Z",
})) });
const lever = board => range(WORLD.jobsPerBoard).map(n => ({
  id: `${board}-${n}`, text: `Software Engineer ${n}`, categories: { location: "Berlin" }, description: text, lists: [],
  applyUrl: `https://jobs.example.com/${board}/${n}`, createdAt: 1766000000000,
}));
const ashby = board => ({ jobs: range(WORLD.jobsPerBoard).map(n => ({
  id: `${board}-${n}`, title: `Software Engineer ${n}`, location: "Munich", jobDescriptionHtml: text,
  jobBoardUrl: `https://jobs.example.com/${board}/${n}`, publishedAt: "2026-12-20T08:00:00Z",
})) });
const careerPage = `<html><body>${"<div>career page</div>".repeat(9000)}</body></html>`;

const profile = {
  fullName: "Load Test", email: "", seniority: "senior", skills: ["TypeScript", "React", "Node"], languages: ["English", "German"],
  locationPreference: "Vienna", experience: [], parsingConfidence: 0.9,
};
const artifact = {
  subjectLine: "Application", salutation: "Dear Hiring Team,", openingHook: "Hook", coreValueParagraph: "Value",
  dachCultureFit: "Fit", closingAndCallToAction: "Closing", fullLetterFormatted: "Letter ".repeat(300), pitch60s: "Pitch ".repeat(80),
};

const boards = new Map();
const board = (kind, name, make) => {
  const key = `${kind}/${name}`;
  if (!boards.has(key)) boards.set(key, JSON.stringify(make(name)));
  return boards.get(key);
};

const counts = { board: 0, ai: 0 };
http.createServer((req, res) => {
  const reply = (delay, body, type = "application/json") => setTimeout(() => {
    res.writeHead(200, { "Content-Type": type, "Content-Length": Buffer.byteLength(body) });
    res.end(body);
  }, delay);
  const [, kind, name] = req.url.split("?")[0].split("/");
  if (req.url === "/counts") return reply(0, JSON.stringify(counts));
  if (req.url.includes("generateContent")) {
    counts.ai++;
    let prompt = "";
    req.on("data", part => { prompt += part; });
    req.on("end", () => reply(WORLD.aiDelayMs, JSON.stringify({ candidates: [{ content: { role: "model", parts: [
      { text: JSON.stringify(prompt.includes("present in this CV") ? profile : artifact) },
    ] } }] })));
    return;
  }
  counts.board++;
  if (kind === "greenhouse") return reply(WORLD.boardDelayMs, board(kind, name, greenhouse));
  if (kind === "lever") return reply(WORLD.boardDelayMs, board(kind, name, lever));
  if (kind === "ashby") return reply(WORLD.boardDelayMs, board(kind, name, ashby));
  reply(WORLD.boardDelayMs, careerPage, "text/html");
}).listen(WORLD.port, "127.0.0.1");
