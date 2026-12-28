// Simulates many people using the app at once, against the built server, the Firebase emulators and stand-ins.
// Run it with: npm run load -- --users 100
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import http from "node:http";
import { parseArgs } from "node:util";
import { WORLD } from "./world-settings.mjs";

const { values: options } = parseArgs({ options: {
  users: { type: "string", default: "100" },
  over: { type: "string", default: "10" }, // seconds in which they all arrive
  mode: { type: "string", default: "journey" }, // journey | pages | scans
  guests: { type: "string", default: "100" }, // percent
  limits: { type: "string", default: "5,100" }, // per person, everyone together (at most 20,1000)
  instances: { type: "string", default: "3" },
  memory: { type: "string", default: "1024" }, // MiB per server; needs root and cgroup v1, 0 turns it off
  server: { type: "string", default: "dist/server.cjs" }, // another build, to compare a change
  out: { type: "string" },
} });
const number = name => Number(options[name]);
const USERS = number("users"), INSTANCES = number("instances"), CONCURRENCY = 80, QUEUE_MS = 10_000;

const { projectId, firestoreDatabaseId, apiKey } = JSON.parse(readFileSync("firebase-applet-config.json", "utf8"));
const { FIRESTORE_EMULATOR_HOST: firestore, FIREBASE_AUTH_EMULATOR_HOST: authHost } = process.env;
if (!firestore || !authHost) {
  // Start the emulators and run again inside them. Real accounts and data are never used.
  const self = ["node", ...process.argv.slice(1)].join(" ");
  const args = ["firebase", "emulators:exec", "--only", "auth,firestore", "--project", projectId, self];
  process.exit(spawnSync("npx", args, { stdio: "inherit" }).status ?? 1);
}
const DOCS = `http://${firestore}/v1/projects/${projectId}/databases/${firestoreDatabaseId}/documents`;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Limits a server like Cloud Run does: 1 CPU and a fixed amount of memory. */
function limitServer(index) {
  if (!number("memory") || !existsSync("/sys/fs/cgroup/memory/cgroup.procs") || process.getuid?.() !== 0) return "";
  const memory = `/sys/fs/cgroup/memory/deepbuild-load-${index}`, cpu = `/sys/fs/cgroup/cpu/deepbuild-load-${index}`;
  mkdirSync(memory, { recursive: true });
  mkdirSync(cpu, { recursive: true });
  writeFileSync(`${memory}/memory.limit_in_bytes`, String(number("memory") * 1024 * 1024));
  writeFileSync(`${cpu}/cpu.cfs_period_us`, "100000");
  writeFileSync(`${cpu}/cpu.cfs_quota_us`, "100000");
  return `echo $$ > ${memory}/cgroup.procs; echo $$ > ${cpu}/cgroup.procs; `;
}

const [userLimit, globalLimit] = options.limits.split(",");
const servers = Array.from({ length: INSTANCES }, (_, index) => {
  const server = { port: 3100 + index, active: 0, waiting: [], restarts: 0, peakMemory: 0, cpuBefore: 0, log: "" };
  server.limited = limitServer(index);
  server.start = () => {
    server.process = spawn("bash", ["-c", `${server.limited}exec node --import ./tests/load/redirect-boards.mjs ${options.server}`], {
      env: {
        ...process.env, NODE_ENV: "production", PORT: String(server.port), GEMINI_API_KEY: "load-test",
        GOOGLE_GEMINI_BASE_URL: `http://127.0.0.1:${WORLD.port}`, LOAD_WORLD_URL: `http://127.0.0.1:${WORLD.port}`,
        ...Object.fromEntries(["JOB_REFRESH", "CV_AI", "CV_FILE", "OPTIONAL_AI"].flatMap(name => [
          [`${name}_ENABLED`, "true"], [`${name}_USER_DAILY_LIMIT`, userLimit], [`${name}_GLOBAL_DAILY_LIMIT`, globalLimit],
        ])),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.process.stdout.resume();
    server.process.stderr.on("data", part => { server.log = (server.log + part).slice(-4000); });
    server.process.on("exit", code => {
      if (server.stopping) return;
      server.restarts++;
      server.lastExit = code;
      server.start();
    });
  };
  server.start();
  return server;
});

const usage = server => {
  try {
    const stat = readFileSync(`/proc/${server.process.pid}/stat`, "utf8").split(") ")[1].split(" ");
    const memory = Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server.process.pid}/status`, "utf8"))?.[1] ?? 0) / 1024;
    return { cpu: (Number(stat[11]) + Number(stat[12])) / 100, memory };
  } catch { return { cpu: 0, memory: 0 }; }
};
let peakBusy = 0;
const sampler = setInterval(() => {
  for (const server of servers) server.peakMemory = Math.max(server.peakMemory, usage(server).memory);
  peakBusy = Math.max(peakBusy, servers.reduce((sum, server) => sum + server.active, 0));
}, 100);

const agent = new http.Agent({ keepAlive: true, maxSockets: Infinity });
function request(url, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method, headers: { ...headers, ...(body && { "Content-Length": Buffer.byteLength(body) }) }, agent }, res => {
      const parts = [];
      res.on("data", part => parts.push(part));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(parts) }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end(body);
  });
}

/** Sends a request the way Cloud Run does: 80 at once per server, then up to 10 seconds in a queue, then 429. */
let next = 0;
async function appRequest(path, init) {
  const server = servers.reduce((best, _, offset) => {
    const candidate = servers[(next + offset) % servers.length];
    return !best || candidate.active + candidate.waiting.length < best.active + best.waiting.length ? candidate : best;
  }, null);
  next++;
  if (server.active >= CONCURRENCY) {
    const allowed = await new Promise(resolve => {
      const entry = () => { clearTimeout(timer); resolve(true); };
      const timer = setTimeout(() => { server.waiting.splice(server.waiting.indexOf(entry), 1); resolve(false); }, QUEUE_MS);
      server.waiting.push(entry);
    });
    if (!allowed) return { status: 429, body: Buffer.from("no server free"), queueFull: true };
  } else server.active++;
  try { return await request(`http://127.0.0.1:${server.port}${path}`, init); }
  finally {
    const waiting = server.waiting.shift();
    if (waiting) waiting(); else server.active--;
  }
}

const steps = new Map();
async function step(name, run) {
  const started = performance.now();
  let result;
  try { result = await run(); } catch (error) { result = { status: error.code || "failed" }; }
  const outcome = result.queueFull ? "429 no server free" : String(result.status);
  if (!steps.has(name)) steps.set(name, { times: [], outcomes: {} });
  const entry = steps.get(name);
  entry.times.push(performance.now() - started);
  entry.outcomes[outcome] = (entry.outcomes[outcome] ?? 0) + 1;
  return result;
}

const value = input => Array.isArray(input) ? { arrayValue: { values: input.map(value) } }
  : typeof input === "boolean" ? { booleanValue: input }
  : typeof input === "number" ? { doubleValue: input }
  : typeof input === "object" ? { mapValue: { fields: fields(input) } }
  : { stringValue: input };
const fields = object => Object.fromEntries(Object.entries(object).map(([key, entry]) => [key, value(entry)]));
const json = { "Content-Type": "application/json" };

async function signIn(guest, index) {
  const [action, body] = guest ? ["signUp", { returnSecureToken: true }] : ["signInWithIdp", {
    postBody: `id_token=${encodeURIComponent(JSON.stringify({ sub: `load-${index}`, email: `load-${index}@example.com`, email_verified: true }))}&providerId=google.com`,
    requestUri: "http://localhost", returnSecureToken: true,
  }];
  const response = await request(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:${action}?key=${apiKey}`,
    { method: "POST", headers: json, body: JSON.stringify(body) });
  const { idToken, localId } = JSON.parse(response.body);
  return { status: response.status, token: idToken, uid: localId };
}

const makeProfile = uid => ({
  fullName: "Load Test", email: "", seniority: "senior", skills: ["TypeScript", "React", "Node"], languages: ["English", "German"],
  locationPreference: "Vienna", experience: [], parsingConfidence: 0.9, userId: uid, hasFetchedJobs: false,
  targetCountry: "Austria", employmentType: "full-time", workModePreference: "any", preferredTitles: ["Software Engineer"],
  updatedAt: new Date().toISOString(),
  privacySettings: { cvProcessingConsent: true, gdprAcceptedAt: "2026-12-01T00:00:00.000Z", dataRetentionDays: 30 },
});

const FIRST_LOAD = ["/", ...readFileSync("dist/index.html", "utf8").match(/\/assets\/[^"]+/g),
  ...readdirSync("dist/assets").filter(name => name.startsWith("inter-latin-wght")).map(name => `/assets/${name}`)];

async function openPage() {
  const files = await Promise.all(FIRST_LOAD.map(path => appRequest(path)));
  return files.find(file => file.status !== 200) ?? files[0];
}

/** Everything a new user does: open, sign in, read a CV, save, scan, write a letter, come back later. */
async function journey(index) {
  await step("Open the app", openPage);
  const guest = (index * 37) % 100 < number("guests");
  const { token, uid } = await step("Sign in", () => signIn(guest, index));
  if (!token) return;
  const signed = { Authorization: `Bearer ${token}`, ...json };
  const profile = makeProfile(uid);
  const post = (path, body) => appRequest(path, { method: "POST", headers: signed, body: JSON.stringify(body) });
  const save = () => request(`${DOCS}/profiles/${uid}`, { method: "PATCH", headers: signed, body: JSON.stringify({ fields: fields(profile) }) });

  await step("Read CV with AI", () => post("/api/parse-cv", { userId: uid, cvText: "Senior engineer. TypeScript, React. ".repeat(100), processingConsent: true }));
  await step("Save profile", save);
  const scan = await step("Scan for jobs", () => post("/api/fetch-live-jobs", { profile, userId: uid, force: true }));
  if (scan.status === 200) {
    const [job] = JSON.parse(scan.body);
    await step("Write cover letter with AI", () => post("/api/generate-artifact", { type: "cover_letter", profile, job, userId: uid }));
    await step("Reopen saved jobs", async () => {
      const query = await request(`${DOCS}:runQuery`, { method: "POST", headers: signed, body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId: "matches" }], limit: 100,
        where: { fieldFilter: { field: { fieldPath: "userId" }, op: "EQUAL", value: { stringValue: uid } } },
      } }) });
      const found = JSON.parse(query.body).filter(row => row.document).length;
      return { status: query.status === 200 && found > 0 ? 200 : `${query.status} with ${found} jobs` };
    });
  }
}

/** Only job scans, to find what one server can carry. */
const scanOnly = signedIn => async index => {
  const { token, uid } = signedIn[index];
  await step("Scan for jobs", () => appRequest("/api/fetch-live-jobs", {
    method: "POST", headers: { Authorization: `Bearer ${token}`, ...json }, body: JSON.stringify({ profile: makeProfile(uid), userId: uid, force: true }),
  }));
};

const world = spawn("node", ["tests/load/outside-world.mjs"], { stdio: "inherit" });
try {
  // Start from an empty database, so an earlier run's usage doesn't count towards the daily limits.
  await request(`http://${firestore}/emulator/v1/projects/${projectId}/databases/${firestoreDatabaseId}/documents`, { method: "DELETE" });
  for (const server of servers) {
    for (let attempt = 0; ; attempt++) {
      try { await request(`http://127.0.0.1:${server.port}/`); break; } catch (error) { if (attempt > 150) throw error; await sleep(200); }
    }
  }
  let person = journey;
  if (options.mode === "pages") person = () => step("Open the app", openPage);
  if (options.mode === "scans") {
    const signedIn = [];
    for (let index = 0; index < USERS; index++) {
      const session = await signIn(false, index);
      await request(`${DOCS}/profiles/${session.uid}`, { method: "PATCH", headers: { Authorization: `Bearer ${session.token}`, ...json }, body: JSON.stringify({ fields: fields(makeProfile(session.uid)) }) });
      signedIn.push(session);
    }
    person = scanOnly(signedIn);
  }
  for (const server of servers) server.cpuBefore = usage(server).cpu;
  const started = performance.now();
  await Promise.all(Array.from({ length: USERS }, async (_, index) => {
    await sleep(index / USERS * number("over") * 1000);
    await person(index);
  }));
  const seconds = (performance.now() - started) / 1000;
  const owner = { Authorization: "Bearer owner" };
  const sources = JSON.parse((await request(`${DOCS}/sources?pageSize=300`, { headers: owner })).body).documents?.length ?? 0;
  const percentile = (times, part) => Math.round(times.sort((a, b) => a - b)[Math.min(times.length - 1, Math.floor(times.length * part))]);
  const result = {
    options, seconds: +seconds.toFixed(1), limited: servers.every(server => server.limited),
    steps: Object.fromEntries([...steps].map(([name, { times, outcomes }]) => [name, {
      outcomes, typicalMs: percentile(times, 0.5), slowMs: percentile(times, 0.95), worstMs: percentile(times, 1),
    }])),
    servers: servers.map(server => ({
      cpuSeconds: +(usage(server).cpu - (server.restarts ? 0 : server.cpuBefore)).toFixed(2),
      peakMemoryMiB: Math.round(server.peakMemory), crashes: server.restarts, exitCode: server.lastExit,
    })),
    peakBusyRequests: peakBusy, companySourcesSaved: sources,
    callsToOutside: JSON.parse((await request(`http://127.0.0.1:${WORLD.port}/counts`)).body),
  };
  console.log(JSON.stringify(result, null, 1));
  for (const server of servers) if (server.restarts) console.log(server.log.slice(-1200));
  if (options.out) writeFileSync(options.out, JSON.stringify(result, null, 1));
} finally {
  clearInterval(sampler);
  for (const server of servers) { server.stopping = true; server.process.kill(); }
  world.kill();
  agent.destroy();
}
