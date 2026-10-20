import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { validateFeed } from './calendar.js';

// Feed links are server requests. Limit them to public HTTPS endpoints and pin DNS
// results for the actual connection, including every redirect.
export function isPublicAddress(address) {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)));
  }
  if (isIP(address) === 6) {
    // Global unicast only; this excludes loopback, ULA, mapped IPv4 and link-local.
    return /^[23][0-9a-f]{3}:/i.test(address) && !/^2001:db8:/i.test(address);
  }
  return false;
}
export function normalizeFeedUrl(value) {
  let url;
  try { url = new URL(String(value).trim().replace(/^webcal:/i, 'https:')); } catch { throw new Error('Enter a valid HTTPS or webcal calendar link.'); }
  if (url.protocol !== 'https:' || (url.port && url.port !== '443') || url.username || url.password) throw new Error('Use an HTTPS or webcal calendar link without a username or password.');
  return url.toString();
}
export async function downloadFeed(value, redirects = 0) {
  const url = new URL(normalizeFeedUrl(value));
  if (redirects > 4) throw new Error('The calendar link redirected too many times.');
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = await lookup(hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) throw new Error('Calendar links must point to a public internet address.');
  const chosen = addresses[0];
  const response = await new Promise((resolve, reject) => {
    const request = https.get(url, { family: chosen.family, lookup: (_host, options, callback) => {
      if (options.all) callback(null, [chosen]); else callback(null, chosen.address, chosen.family);
    }, headers: { 'User-Agent': 'HearthCalendar/1.0', Accept: 'text/calendar' }, signal: AbortSignal.timeout(15000) }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode)) { res.resume(); resolve({ redirect: res.headers.location }); return; }
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`Calendar provider returned HTTP ${res.statusCode}. Check that sharing is enabled.`)); return; }
      const chunks = []; let bytes = 0;
      res.on('data', chunk => { bytes += chunk.length; if (bytes > 5 * 1024 * 1024) { request.destroy(new Error('Calendar exceeds the 5 MB limit.')); } else chunks.push(chunk); });
      res.on('end', () => resolve({ text: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    request.on('error', reject);
  });
  if (response.redirect) return downloadFeed(new URL(response.redirect, url).toString(), redirects + 1);
  validateFeed(response.text);
  return response.text;
}
