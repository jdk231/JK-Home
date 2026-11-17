import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import path from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Config } from "./config";
import { Store, digest, type Account } from "./store";
import { accountSchema, usernameSchema, hashPassword, verifyPassword, sessionToken, sessionCookie, checkOrigin, Limiter } from "./auth";
import { readJson, json, securityHeaders } from "./http";
import { HttpError } from "./errors";
import { models, analyzePhoto, photoRequest, modelSupportsVision } from "./ollama";
import { importPage } from "./importer";
import type { Cells } from "../lib/model";
const incoming = z.record(z.string().min(1).max(240).regex(/^(pref|recipe|pantry|slot|checked|grocery|shopping|price|expense):/), z.object({value: z.unknown(), stamp: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER), actor: z.string().min(1).max(100)}));
const types: Record<string, string> = {".woff2": "font/woff2", ".woff": "font/woff", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8", ".json": "application/json"};

export function createApp(config: Config, store = new Store(config.dataDir), calendar?: (request: import("node:http").IncomingMessage, response: import("node:http").ServerResponse) => void) {
  const limits = new Limiter(); let aiBusy = false;
  const setupCode = store.accountCount() === 0 ? randomBytes(18).toString("base64url") : "";
  if (setupCode) store.setMeta("setup-code", digest(setupCode));
  const viewUser = (user: Account) => ({id: store.household, accountId: user.id, name: user.name, email: user.username, role: user.role});
  const setSession = (response: import("node:http").ServerResponse, user: Account) => {
    const session = store.newSession(user.id);
    response.setHeader("Set-Cookie", sessionCookie(config, session.token, session.expires));
  };
  const server = createServer(async (request, response) => {
    securityHeaders(response, config.secure);
    try {
      const url = new URL(request.url || "/", config.origin), method = request.method || "GET";
      if (url.pathname === "/api/health" && method === "GET") { json(response, {ok: true}); return; }
      if (url.pathname.startsWith("/api/")) {
        if (calendar && (url.pathname === "/api/calendar" || url.pathname.startsWith("/api/calendar/"))) {
          if (!["GET", "HEAD", "POST", "PUT", "DELETE"].includes(method)) throw new HttpError(405, "Method not allowed.");
          if (!["GET", "HEAD"].includes(method)) checkOrigin(request, config);
          const account = store.session(sessionToken(request, config));
          if (!account) throw new HttpError(401, "Sign in to J&K Home.");
          limits.take(`requests:${account.id}`, 600, 60_000);
          request.url = `/api${url.pathname.slice("/api/calendar".length)}${url.search}`;
          calendar(request, response); return;
        }
        if (!["GET", "POST"].includes(method)) throw new HttpError(405, "Method not allowed.");
        if (method === "POST") checkOrigin(request, config);
        const token = sessionToken(request, config), user = store.session(token);
        if (url.pathname === "/api/session" && method === "GET") { json(response, user ? {user: viewUser(user)} : {user: null, needsSetup: store.accountCount() === 0}, user ? 200 : 401); return; }
        if (url.pathname === "/api/setup" && method === "POST") {
          limits.take("setup", 5, 15 * 60_000);
          if (store.accountCount()) throw new HttpError(409, "This kitchen already has an owner. Sign in instead.");
          const input = accountSchema.extend({code: z.string().max(100)}).parse(await readJson(request, 4000));
          const actual = Buffer.from(digest(input.code)), expected = Buffer.from(store.getMeta("setup-code"));
          if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new HttpError(403, "The setup code does not match. Check the container log.");
          const password = await hashPassword(input.password);
          const account = store.transaction(() => {
            if (store.accountCount()) throw new HttpError(409, "This kitchen already has an owner.");
            const created = store.addAccount(input.username, input.name, password, "admin");
            store.setMeta("setup-code", ""); return created;
          });
          setSession(response, account); json(response, {user: viewUser(account)}, 201); return;
        }
        if (url.pathname === "/api/login" && method === "POST") {
          const input = z.object({username: usernameSchema, password: z.string().min(1).max(200)}).parse(await readJson(request, 4000));
          limits.take("login-global", 40, 15 * 60_000); limits.take(`login:${input.username}`, 8, 15 * 60_000);
          const account = store.account(input.username);
          const dummy = "scrypt:00000000000000000000000000000000:" + "00".repeat(64);
          if (!await verifyPassword(input.password, account?.password || dummy) || !account) throw new HttpError(401, "The username or password is incorrect.");
          limits.clear(`login:${input.username}`); setSession(response, account); json(response, {user: viewUser(account)}); return;
        }
        if (!user) throw new HttpError(401, "Sign in to open your household kitchen.");
        limits.take(`requests:${user.id}`, 600, 60_000);
        if (url.pathname === "/api/logout" && method === "POST") {
          store.removeSession(token); response.setHeader("Set-Cookie", sessionCookie(config, "", 0)); json(response, {ok: true}); return;
        }
        if (url.pathname === "/api/accounts" && method === "GET") { json(response, {accounts: store.accounts()}); return; }
        if (url.pathname === "/api/accounts" && method === "POST") {
          if (user.role !== "admin") throw new HttpError(403, "Only the kitchen owner can add an account.");
          const input = accountSchema.parse(await readJson(request, 4000));
          if (store.account(input.username)) throw new HttpError(409, "That username is already in use.");
          if (store.accountCount() >= 12) throw new HttpError(422, "This household supports up to 12 accounts.");
          const password = await hashPassword(input.password);
          store.addAccount(input.username, input.name, password, "member"); json(response, {accounts: store.accounts()}, 201); return;
        }
        if (url.pathname === "/api/password" && method === "POST") {
          limits.take(`password:${user.id}`, 8, 15 * 60_000);
          const input = z.object({current: z.string().max(200), password: accountSchema.shape.password}).parse(await readJson(request, 4000));
          if (!await verifyPassword(input.current, user.password)) throw new HttpError(403, "Your current password does not match.");
          store.changePassword(user.id, await hashPassword(input.password)); setSession(response, user); json(response, {ok: true}); return;
        }
        if (url.pathname === "/api/sync" && method === "GET") { json(response, {cells: store.readCells()}); return; }
        if (url.pathname === "/api/sync" && method === "POST") {
          const parsed = incoming.parse(await readJson(request));
          const cells: Cells = Object.fromEntries(Object.entries(parsed).map(([key, cell]) => [key, {value: cell.value, stamp: cell.stamp, actor: cell.actor}]));
          if (Object.keys(cells).length > 100) throw new HttpError(400, "Send at most 100 records at a time.");
          try { store.writeCells(cells); } catch (e) { throw new HttpError(400, e instanceof Error ? e.message : "Invalid kitchen update."); }
          json(response, {cells: store.readCells()}); return;
        }
        if (url.pathname === "/api/backup" && method === "GET") {
          response.setHeader("Content-Disposition", 'attachment; filename="meal-plan-app-kitchen-backup.json"');
          json(response, {app: "J&K Home", version: 1, exportedAt: new Date().toISOString(), cells: store.readCells()}); return;
        }
        if (url.pathname === "/api/import" && method === "POST") {
          limits.take(`imports:${user.id}`, 20, 60_000);
          const input = z.object({url: z.string().max(3000)}).parse(await readJson(request, 4000));
          try { json(response, {recipe: await importPage(input.url)}); }
          catch (e) { throw e instanceof HttpError ? e : new HttpError(422, "This page could not be read. Paste the recipe text instead."); }
          return;
        }
        if (url.pathname === "/api/ai/config" && method === "GET") {
          const model = store.getMeta("ollama-model") || config.ollamaModel;
          try { json(response, {model, models: await models(config), connected: true}); }
          catch { json(response, {model, models: [], connected: false, message: "Cannot reach Ollama. Check its server address and container network. Core kitchen features still work."}); }
          return;
        }
        if (url.pathname === "/api/ai/config" && method === "POST") {
          if (user.role !== "admin") throw new HttpError(403, "Only the kitchen owner can change the AI model.");
          const input = z.object({model: z.string().min(1).max(200)}).parse(await readJson(request, 1000));
          if (!await modelSupportsVision(config, input.model)) throw new HttpError(422, "This model does not support images. Select a vision model.");
          store.setMeta("ollama-model", input.model); json(response, {ok: true}); return;
        }
        if (url.pathname === "/api/ai/photo" && method === "POST") {
          limits.take(`photos:${user.id}`, 12, 60_000);
          if (aiBusy) throw new HttpError(429, "Ollama is reading another photo. Try again after it finishes.");
          const input = photoRequest.parse(await readJson(request, 3_100_000));
          aiBusy = true;
          try { json(response, {result: await analyzePhoto(config, store.getMeta("ollama-model") || config.ollamaModel, input.kind, input.data)}); }
          catch (e) { throw e instanceof HttpError ? e : new HttpError(503, "Ollama is unavailable or took too long. Try again, choose another model, or enter the information manually."); }
          finally { aiBusy = false; }
          return;
        }
        throw new HttpError(404, "This kitchen endpoint does not exist.");
      }
      if (!["GET", "HEAD"].includes(method)) throw new HttpError(405, "Method not allowed.");
      let pathname: string;
      try { pathname = decodeURIComponent(url.pathname); } catch { throw new HttpError(400, "Invalid path."); }
      if (pathname.includes("\\") || pathname.includes("\0") || pathname.split("/").some(s => s.startsWith("."))) throw new HttpError(404, "Not found.");
      const target = path.resolve(config.clientDir, `.${pathname === "/" ? "/index.html" : pathname}`);
      if (!target.startsWith(config.clientDir + path.sep)) throw new HttpError(404, "Not found.");
      let stats; try { stats = statSync(target); } catch { throw new HttpError(404, "Not found."); }
      if (!stats.isFile()) throw new HttpError(404, "Not found.");
      response.writeHead(200, {"Content-Type": types[path.extname(target)] || "application/octet-stream", "Content-Length": stats.size, "Cache-Control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache"});
      if (method === "HEAD") response.end(); else createReadStream(target).on("error", () => response.destroy()).pipe(response);
    } catch (error) {
      if (response.headersSent) { response.destroy(); return; }
      if (error instanceof HttpError) json(response, {error: error.message}, error.status);
      else if (error instanceof z.ZodError) json(response, {error: error.issues[0]?.message || "Invalid request."}, 400);
      else { console.error("Kitchen request failed:", error instanceof Error ? error.message : "Unknown error"); json(response, {error: "The kitchen could not complete this request. Check the container log."}, 500); }
    }
  });
  server.requestTimeout = 30_000; server.headersTimeout = 15_000; server.keepAliveTimeout = 5000;
  return {server, store, setupCode};
}
