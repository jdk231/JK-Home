import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import https from "node:https";
import { fromJsonLD } from "../lib/import-recipe";
import { HttpError } from "./errors";
const blocked = new BlockList();
for (const [address, prefix] of [["0.0.0.0",8],["10.0.0.0",8],["100.64.0.0",10],["127.0.0.0",8],["169.254.0.0",16],["172.16.0.0",12],["192.0.0.0",24],["192.0.2.0",24],["192.168.0.0",16],["198.18.0.0",15],["198.51.100.0",24],["203.0.113.0",24],["224.0.0.0",4],["240.0.0.0",4]] as const) blocked.addSubnet(address, prefix, "ipv4");
const globalV6 = new BlockList(); globalV6.addSubnet("2000::", 3, "ipv6");
blocked.addSubnet("2001::", 23, "ipv6"); blocked.addSubnet("2001:db8::", 32, "ipv6"); blocked.addSubnet("2002::", 16, "ipv6");
export function publicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  return family === 6 && globalV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}
export function publicRecipeUrl(value: string) {
  const u = new URL(value), host = u.hostname.toLowerCase();
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443") || isIP(host) || host.includes(":") || !host.includes(".") || /(^|\.)(localhost|local|internal|test|invalid|home|lan)$/.test(host) || host.endsWith(".arpa") || host.endsWith(".ts.net")) throw new HttpError(422, "Use a public HTTPS recipe-page URL, or paste the recipe text.");
  return u;
}
async function readPage(url: URL): Promise<{status: number; location?: string; html: string}> {
  // Pin the checked address into the socket's lookup: a hostname cannot rebind to the LAN between validation and connection.
  const addresses = await lookup(url.hostname, {all: true});
  if (!addresses.length || addresses.some(a => !publicAddress(a.address))) throw new HttpError(422, "Recipe imports cannot access private or local network addresses.");
  const address = addresses.find(a => a.family === 4) || addresses[0];
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {Accept: "text/html", "Accept-Encoding": "identity", "User-Agent": "MealPlanApp/1.0 recipe importer"},
      signal: AbortSignal.timeout(12_000),
      lookup: (_host, options, callback) => {
        if (typeof options === "object" && options.all) callback(null, [address]);
        else callback(null, address.address, address.family);
      },
    }, response => {
      const status = response.statusCode || 500;
      if (status >= 300 && status < 400) { response.resume(); resolve({status, location: response.headers.location, html: ""}); return; }
      if (status !== 200 || !response.headers["content-type"]?.includes("text/html")) { response.resume(); reject(new HttpError(422, "This site could not be read. Paste the recipe text instead.")); return; }
      let bytes = 0; const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > 2_000_000) { response.destroy(); reject(new HttpError(422, "This page is too large. Paste the recipe text instead.")); }
        else chunks.push(chunk);
      });
      response.on("error", reject);
      response.on("end", () => resolve({status, html: Buffer.concat(chunks).toString("utf8")}));
    });
    request.on("error", reject);
  });
}
export async function importPage(input: string) {
  let url = publicRecipeUrl(input);
  for (let redirect = 0; redirect < 4; redirect++) {
    const page = await readPage(url);
    if (page.status >= 300 && page.status < 400) {
      if (!page.location) throw new HttpError(422, "The recipe page redirected without a destination.");
      url = publicRecipeUrl(new URL(page.location, url).href); continue;
    }
    const recipe = fromJsonLD(page.html);
    if (!recipe?.ingredients?.length) throw new HttpError(422, "No structured recipe found. Paste its text instead; social videos generally need a transcript.");
    return {...recipe, source: url.href};
  }
  throw new HttpError(422, "This recipe page redirected too many times. Paste the text instead.");
}
