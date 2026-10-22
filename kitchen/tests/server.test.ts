import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import { createServer } from "node:http";
import { createApp } from "../server/app";
import { readConfig } from "../server/config";
import { Store } from "../server/store";
import { sessionCookie, Limiter } from "../server/auth";
import { publicAddress, publicRecipeUrl } from "../server/importer";
import { analyzePhoto } from "../server/ollama";
import { recipeSchema } from "../lib/validation";
import { STARTER_RECIPES } from "../lib/recipes";
const password = "test-only-password-12345";
test("household setup, independent logins, authorization, sync and persistence", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "meal-plan-app-test-"));
  const config = readConfig({DATA_DIR: directory, APP_ORIGIN: "http://localhost:3131"});
  const app = createApp(config);
  app.server.listen(0, "127.0.0.1"); await once(app.server, "listening");
  const port = (app.server.address() as import("node:net").AddressInfo).port;
  const call = (url: string, cookie = "", body?: unknown, origin = config.origin) => fetch(`http://127.0.0.1:${port}${url}`, {method: body === undefined ? "GET" : "POST", headers: {cookie, Origin: origin, ...(body === undefined ? {} : {"Content-Type": "application/json"})}, body: body === undefined ? undefined : JSON.stringify(body)});
  try {
    assert.equal((await call("/api/sync")).status, 401);
    assert.equal((await call("/private-data/recipe-mega-doc.json")).status, 404);
    assert.equal((await call("/../server/main.ts")).status, 404);
    const anonymous = await (await call("/api/session")).json(); assert.equal(anonymous.needsSetup, true);
    assert.equal((await call("/api/setup", "", {code: app.setupCode, username: "joe", name: "Joe", password}, "https://attacker.example")).status, 403);
    assert.equal((await call("/api/setup", "", {code: "wrong", username: "joe", name: "Joe", password})).status, 403);
    const ownerResponse = await call("/api/setup", "", {code: app.setupCode, username: "joe", name: "Joe", password}); assert.equal(ownerResponse.status, 201);
    const ownerCookie = ownerResponse.headers.get("set-cookie")!.split(";")[0], owner = (await ownerResponse.json()).user;
    assert.ok(ownerResponse.headers.get("set-cookie")!.includes("HttpOnly"));
    assert.equal((await call("/api/setup", "", {code: app.setupCode, username: "other", name: "Other", password})).status, 409);
    // Fresh installations have no private records. Starter recipes live in the client.
    assert.deepEqual((await (await call("/api/sync", ownerCookie)).json()).cells, {});
    app.store.writeCells({"recipe:test": {value: {...STARTER_RECIPES[0], id: "test"}, stamp: 1, actor: "test"}});
    const seeded = (await (await call("/api/sync", ownerCookie)).json()).cells;
    assert.equal(Object.keys(seeded).length, 1);
    for (const [key, cell] of Object.entries(seeded) as [string, {value: unknown}][]) if (key.startsWith("recipe:")) recipeSchema.parse(cell.value);
    assert.equal((await call("/api/login", "", {username: "joe", password: "incorrect"})).status, 401);
    assert.equal((await call("/api/accounts", ownerCookie, {username: "partner", name: "Partner", password})).status, 201);
    const memberResponse = await call("/api/login", "", {username: "partner", password}); assert.equal(memberResponse.status, 200);
    const memberCookie = memberResponse.headers.get("set-cookie")!.split(";")[0], member = (await memberResponse.json()).user;
    assert.equal(member.id, owner.id); assert.notEqual(member.accountId, owner.accountId);
    assert.equal((await call("/api/accounts", memberCookie, {username: "extra", name: "Extra", password})).status, 403);
    const cell = (value: unknown, stamp: number, actor = "device-a") => ({value, stamp, actor});
    assert.equal((await call("/api/sync", ownerCookie, {"pref:budget": cell(77, 1000)})).status, 200);
    assert.equal((await call("/api/sync", memberCookie, {"pref:budget": cell(99, 999), "pref:store": cell("Aldi", 1000)})).status, 200);
    const shared = (await (await call("/api/sync", memberCookie)).json()).cells; assert.equal(shared["pref:budget"].value, 77); assert.equal(shared["pref:store"].value, "Aldi");
    assert.equal((await call("/api/sync", ownerCookie, {"pref:budget": cell(-3, 2000), "pref:store": cell("bad partial write", 2000)})).status, 400);
    assert.equal(app.store.readCells()["pref:store"].value, "Aldi");
    assert.equal((await call("/api/sync", ownerCookie, {"pref:budget": cell(800, 3000)}, "https://attacker.example")).status, 403);
    const recipeKey = Object.keys(seeded).find(k => k.startsWith("recipe:"))!; await call("/api/sync", ownerCookie, {[recipeKey]: cell(null, Date.now() + 5000)});
    const backupPath = app.store.backup(); const backup = JSON.parse(readFileSync(backupPath, "utf8"));
    assert.equal(backup.app, "Home Planner"); assert.equal(backup.cells[recipeKey].value, null); assert.ok(!readFileSync(backupPath, "utf8").includes("scrypt:"));
    const accounts = await (await call("/api/accounts", memberCookie)).text(); assert.ok(!accounts.includes("scrypt:"));
    const wrongPassword = await call("/api/password", memberCookie, {current: "wrong", password: "a-new-password-12345"}); assert.equal(wrongPassword.status, 403);
    const change = await call("/api/password", memberCookie, {current: password, password: "a-new-password-12345"}); assert.equal(change.status, 200);
    assert.equal((await call("/api/session", memberCookie)).status, 401);
    assert.equal((await call("/api/session", ownerCookie)).status, 200);
    await call("/api/logout", ownerCookie, {}); assert.equal((await call("/api/session", ownerCookie)).status, 401);
    const secureConfig = readConfig({APP_ORIGIN: "https://recipes.example.ts.net"});
    const secureCookie = sessionCookie(secureConfig, "token", Date.now() + 10000); assert.ok(secureCookie.startsWith("__Host-home-planner=")); assert.ok(secureCookie.includes("Secure;")); assert.ok(secureCookie.includes("SameSite=Strict"));
    await new Promise<void>(resolve => app.server.close(() => resolve())); app.store.close();
    const reopened = new Store(directory); assert.equal(reopened.readCells()[recipeKey].value, null); assert.equal(reopened.readCells()["pref:budget"].value, 77); assert.equal(reopened.accountCount(), 2); reopened.close();
  } finally {
    if (app.server.listening) await new Promise<void>(resolve => app.server.close(() => resolve()));
    try { app.store.close(); } catch {}
    rmSync(directory, {recursive: true, force: true});
  }
});
test("URL import blocks private, loopback, Tailscale, mapped IPv6 and unsafe schemes", () => {
  for (const address of ["127.0.0.1", "10.0.0.1", "192.168.1.10", "172.16.0.1", "169.254.169.254", "100.64.0.1", "::1", "fc00::1", "fe80::1", "::ffff:192.168.1.10", "2001:db8::1", "2002:c0a8:e7::1"]) assert.equal(publicAddress(address), false, address);
  assert.equal(publicAddress("1.1.1.1"), true); assert.equal(publicAddress("2606:4700:4700::1111"), true);
  for (const url of ["http://example.com", "https://127.0.0.1", new URL("https://example.com").href.replace("https://", "https://" + "test" + ":" + "test" + "@"), "https://example.com:11434", "https://tower.local", "https://recipes.example.ts.net", "file:///etc/passwd"]) assert.throws(() => publicRecipeUrl(url));
  assert.equal(publicRecipeUrl("https://www.example.com/recipe").hostname, "www.example.com");
});
test("login throttles repeated attempts and configuration requires a safe origin", () => {
  const limiter = new Limiter(); limiter.take("login", 2, 60000); limiter.take("login", 2, 60000); assert.throws(() => limiter.take("login", 2, 60000)); limiter.clear("login"); limiter.take("login", 2, 60000);
  assert.throws(() => readConfig({NODE_ENV: "production"})); assert.throws(() => readConfig({APP_ORIGIN: "http://public.example.com"})); assert.throws(() => readConfig({APP_ORIGIN: "https://example.com/path"}));
});
test("photo analysis uses local Ollama with constrained output and rejects non-vision models", async () => {
  let received: any;
  const stub = createServer(async (request, response) => {
    const chunks: Buffer[] = []; for await (const chunk of request) chunks.push(chunk); const body = JSON.parse(Buffer.concat(chunks).toString());
    response.setHeader("Content-Type", "application/json");
    if (request.url === "/api/show") response.end(JSON.stringify({capabilities: body.model === "vision" ? ["vision", "completion"] : ["completion"]}));
    else { received = body; response.end(JSON.stringify({message: {content: JSON.stringify({items: [{name: "carrot", quantity: 2, unit: "each"}]})}})); }
  });
  stub.listen(0, "127.0.0.1"); await once(stub, "listening");
  const config = readConfig({OLLAMA_BASE_URL: `http://127.0.0.1:${(stub.address() as import("node:net").AddressInfo).port}`});
  try {
    const result = await analyzePhoto(config, "vision", "pantry", Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64"));
    assert.deepEqual(result, {items: [{name: "carrot", quantity: 2, unit: "each"}]}); assert.equal(received.stream, false); assert.equal(received.think, false); assert.equal(received.format.type, "object"); assert.equal(received.messages[0].images.length, 1);
    await assert.rejects(analyzePhoto(config, "text-only", "pantry", Buffer.from([0xff, 0xd8]).toString("base64")), /vision-capable/);
  } finally { await new Promise<void>(resolve => stub.close(() => resolve())); }
});
