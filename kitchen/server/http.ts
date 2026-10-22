import type { IncomingMessage, ServerResponse } from "node:http";
import { HttpError } from "./errors";
export async function readJson(request: IncomingMessage, max = 2_000_000): Promise<unknown> {
  if (Number(request.headers["content-length"]) > max) throw new HttpError(413, "This update is too large.");
  if (request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") throw new HttpError(415, "Send a JSON request.");
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of request) { size += chunk.length; if (size > max) throw new HttpError(413, "This update is too large."); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new HttpError(400, "Unreadable JSON request."); }
}
export function json(response: ServerResponse, value: unknown, status = 200) {
  response.writeHead(status, {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"});
  response.end(JSON.stringify(value));
}
export function securityHeaders(response: ServerResponse, secure: boolean) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Frame-Options", "SAMEORIGIN");
  response.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  response.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; worker-src 'self'; manifest-src 'self'");
  if (secure) response.setHeader("Strict-Transport-Security", "max-age=31536000");
}
