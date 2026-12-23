import axios from "axios";
import dns from "dns";
import http from "http";
import https from "https";
import net from "net";

/** An error whose message is safe and friendly enough to show to the user. */
export class UserFacingError extends Error {
  constructor(message: string, public code: string, public status = 422) {
    super(message);
  }
}

const blocked = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(address, prefix, "ipv4");
}

const globalIpv6 = new net.BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");
// Ranges inside 2000::/3 that embed IPv4 addresses or are not routable.
const blockedIpv6 = new net.BlockList();
blockedIpv6.addSubnet("2001::", 32, "ipv6");
blockedIpv6.addSubnet("2001:db8::", 32, "ipv6");
blockedIpv6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(address: string): boolean {
  if (net.isIPv4(address)) return !blocked.check(address, "ipv4");
  if (net.isIPv6(address)) {
    return globalIpv6.check(address, "ipv6") && !blockedIpv6.check(address, "ipv6");
  }
  return false;
}

// The end-to-end tests serve job pages from localhost. This only applies when
// the server already runs against the Firebase Auth emulator, never in production.
const allowPrivate = () =>
  process.env.NODE_ENV !== "production" && !!process.env.FIREBASE_AUTH_EMULATOR_HOST;

const badUrl = () =>
  new UserFacingError("That doesn't look like a link to a public web page. Please check it and try again.", "invalid_url", 400);

/** Parses a user-supplied link and rejects anything that isn't a public web address. */
export function parsePublicUrl(input: unknown): URL {
  if (typeof input !== "string" || input.length > 2000) throw badUrl();
  const trimmed = input.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw badUrl();
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw badUrl();
  if (url.username || url.password) throw badUrl();
  if (allowPrivate()) return url;

  const host = url.hostname.replace(/^\[|\]$/g, "");
  // Node skips the DNS lookup below for literal IPs, so they are checked here.
  if (net.isIP(host) ? !isPublicAddress(host) : !host.includes(".")) throw badUrl();
  if (url.port) throw badUrl();
  return url;
}

// Checking inside the connection's own lookup means the address we validate is
// the address we connect to, so a DNS answer can't change in between.
const guardedLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    if (!allowPrivate() && addresses.some(a => !isPublicAddress(a.address))) {
      return callback(badUrl(), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/** Downloads a public web page without letting the link reach our own network. */
export async function fetchPublicPage(url: URL): Promise<string> {
  const response = await axios.get<string>(url.href, {
    httpAgent: new http.Agent({ lookup: guardedLookup } as http.AgentOptions),
    httpsAgent: new https.Agent({ lookup: guardedLookup } as https.AgentOptions),
    proxy: false,
    maxRedirects: 5,
    beforeRedirect: (options: Record<string, any>) => {
      parsePublicUrl(options.href);
    },
    maxContentLength: 3 * 1024 * 1024,
    signal: AbortSignal.timeout(8000),
    responseType: "text",
    transformResponse: data => data,
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": "Mozilla/5.0 (compatible; DACHJobMatcher/1.0)",
    },
  });
  if (!/html/i.test(String(response.headers["content-type"] || ""))) {
    throw new Error("Not an HTML page");
  }
  return response.data;
}
