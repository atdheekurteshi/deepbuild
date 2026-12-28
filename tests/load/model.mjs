// Works out what 100 to 1 million simultaneous users need, from what run.mjs measured on one computer.
// The result is an estimate: nothing here was run at 100,000 or 1 million users.
const measured = {
  cpuPerVisit: 0.12, // server CPU seconds for one whole visit
};
const assumed = {
  visitSeconds: 600, // how long a person keeps the app open, arriving evenly
  busySecondsPerVisit: 14, // time requests stay open: reading the CV 6, scan 2, letter 6
  serverUse: 0.7, // keep 30% spare
  boardMegabytesPerScan: 7.7,
  aiTokensIn: 5000, aiTokensOut: 4000, // two AI requests per visit
};
// From Google's public documentation, read in December 2026.
const google = {
  requestsPerServer: 80,
  aiDollarsPerMillionIn: 1.5, aiDollarsPerMillionOut: 7.5, // Gemini 3.6 Flash from 1 January 2027
  aiDollarsPer10Minutes: { "tier 1": 10, "tier 2": 50, "tier 3": 200 },
  accountLookupsPerMinute: 500_000,
  readsPer100k: 0.03, writesPer100k: 0.09,
};
// Counted in the code for one signed-in visit: CV, profile, scan with 40 jobs, letter, reopening.
const perVisit = { boardRequests: 10, reads: 142, writes: 89, accountLookups: 6, downloadMegabytes: 1.35 };

const aiPerVisit = (assumed.aiTokensIn * google.aiDollarsPerMillionIn + assumed.aiTokensOut * google.aiDollarsPerMillionOut) / 1e6;
const databasePerVisit = (perVisit.reads * google.readsPer100k + perVisit.writes * google.writesPer100k) / 1e5;
const visitsPerServer = assumed.serverUse * Math.min(1 / measured.cpuPerVisit, google.requestsPerServer / assumed.busySecondsPerVisit);

console.table([100, 1_000, 10_000, 100_000, 1_000_000].map(users => {
  const visits = users / assumed.visitSeconds; // per second
  return {
    "users": users,
    "visits/s": +visits.toFixed(2),
    "servers": Math.ceil(visits / visitsPerServer),
    "job board requests/s": Math.round(visits * perVisit.boardRequests),
    "job board GB/s": +(visits * assumed.boardMegabytesPerScan / 1000).toFixed(2),
    "database writes/s": Math.round(visits * perVisit.writes),
    "account lookups/min": Math.round(visits * perVisit.accountLookups * 60),
    "AI $ per 10 min": Math.round(visits * 600 * aiPerVisit),
    "database $ per 10 min": +(visits * 600 * databasePerVisit).toFixed(2),
    "first download GB": +(users * perVisit.downloadMegabytes / 1000).toFixed(1),
  };
}));
console.log(`One server carries about ${visitsPerServer.toFixed(1)} visits a second, or ${Math.round(visitsPerServer * assumed.visitSeconds)} people using the app.`);
console.log(`AI costs about $${aiPerVisit.toFixed(4)} per visit.`);
for (const [tier, dollars] of Object.entries(google.aiDollarsPer10Minutes)) {
  console.log(`Gemini ${tier} ($${dollars} per 10 minutes) is enough for about ${Math.round(dollars / aiPerVisit / 600 * assumed.visitSeconds)} people at once.`);
}
console.log(`Account lookups reach Google's limit at about ${Math.round(google.accountLookupsPerMinute / 60 / perVisit.accountLookups * assumed.visitSeconds)} people at once.`);
