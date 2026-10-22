import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import type { Config } from "./config";
import type { IncomingMessage } from "node:http";
import { HttpError } from "./errors";
const scryptAsync = promisify(scrypt);
export const usernameSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._-]{2,39}$/, "Use 3–40 letters, numbers, dots, dashes or underscores for the username.");
export const accountSchema = z.object({username: usernameSchema, name: z.string().trim().min(1).max(80), password: z.string().min(12, "Use a password with at least 12 characters.").max(200)});
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scryptAsync(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${derived.toString("hex")}`;
}
export async function verifyPassword(password: string, saved: string) {
  const [, salt, hash] = saved.split(":");
  if (!salt || !hash) return false;
  const derived = await scryptAsync(password, salt, 64) as Buffer, expected = Buffer.from(hash, "hex");
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}
export const cookieName = (config: Config) => config.secure ? "__Host-home-planner" : "home-planner-dev";
export function sessionToken(request: IncomingMessage, config: Config) {
  return (request.headers.cookie || "").split(";").map(c => c.trim()).find(c => c.startsWith(`${cookieName(config)}=`))?.slice(cookieName(config).length + 1) || "";
}
export function sessionCookie(config: Config, token: string, expires: number) {
  return `${cookieName(config)}=${token}; Path=/; HttpOnly; SameSite=Strict; ${config.secure ? "Secure; " : ""}Expires=${new Date(expires).toUTCString()}; Max-Age=${token ? 30 * 86400 : 0}`;
}
export function checkOrigin(request: IncomingMessage, config: Config) {
  if (request.headers.origin !== config.origin) throw new HttpError(403, "Open the app using its configured address, then try again.");
}
export class Limiter {
  private entries = new Map<string, {count: number; until: number}>();
  take(key: string, limit: number, window: number) {
    const now = Date.now();
    if (this.entries.size > 1000) for (const [k, v] of this.entries) if (v.until <= now) this.entries.delete(k);
    const entry = this.entries.get(key);
    if (entry && entry.until > now) {
      if (entry.count >= limit) throw new HttpError(429, "Too many attempts. Wait a few minutes and try again.");
      entry.count++;
    } else this.entries.set(key, {count: 1, until: now + window});
  }
  clear(key: string) { this.entries.delete(key); }
}
