// Loaded into the app server with --import, so job scans reach the stand-in instead of real companies.
const world = process.env.LOAD_WORLD_URL;
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === "string" ? input : input.url ?? input.href);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return realFetch(input, init);
  const name = url.pathname.split("/");
  const path = url.hostname === "boards-api.greenhouse.io" ? `greenhouse/${name[3]}`
    : url.hostname === "api.lever.co" ? `lever/${name[3]}`
    : url.hostname === "api.ashbyhq.com" ? `ashby/${name[3]}`
    : `page/${url.hostname}`;
  return realFetch(`${world}/${path}`, init);
};
