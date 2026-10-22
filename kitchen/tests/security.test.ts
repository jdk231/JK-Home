import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import { createApp } from "../server/app";
import { readConfig } from "../server/config";
import { Store, digest } from "../server/store";
import { backupValues } from "../lib/backup";
import { newId } from "../lib/id";

test("private-LAN HTTP can generate device and record IDs without randomUUID", () => {
  let called = false;
  const source = {getRandomValues: (bytes: Uint8Array) => { called = true; bytes.fill(42); return bytes; }} as unknown as Crypto;
  assert.match(newId(source), /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.equal(called, true);
});

test("HTTPS proxy origins enforce secure sessions, origin checks, JSON types, and authentication", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "meal-plan-app-security-"));
  const config = readConfig({APP_ORIGIN: "https://meal.example.ts.net", DATA_DIR: directory});
  const app = createApp(config);
  app.server.listen(0, "127.0.0.1"); await once(app.server, "listening");
  const url = `http://127.0.0.1:${(app.server.address() as import("node:net").AddressInfo).port}`;
  const account = {code: app.setupCode, username: "owner", name: "Owner", password: "test-only-unique-password"};
  const post = (endpoint: string, body: string, type = "application/json", origin: string | null = config.origin, cookie = "") => fetch(url + endpoint, {method: "POST", headers: {"Content-Type": type, ...(origin ? {Origin: origin} : {}), Cookie: cookie, "X-Forwarded-Proto": "http"}, body});
  try {
    for (const endpoint of ["/api/sync", "/api/accounts", "/api/backup", "/api/ai/config"]) {
      const response = await fetch(url + endpoint);
      assert.equal(response.status, 401, endpoint);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.match(response.headers.get("content-security-policy")!, /object-src 'none'/);
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    }
    assert.equal((await post("/api/setup", JSON.stringify({...account, password: "short"}))).status, 400);
    assert.equal(app.store.accountCount(), 0);
    assert.equal((await post("/api/setup", JSON.stringify(account), "application/json", null)).status, 403);
    assert.equal((await post("/api/setup", JSON.stringify(account), "application/json-fake")).status, 415);
    const response = await post("/api/setup", JSON.stringify(account));
    assert.equal(response.status, 201);
    const cookie = response.headers.get("set-cookie")!;
    assert.match(cookie, /^__Host-home-planner=/);
    for (const flag of ["HttpOnly", "SameSite=Strict", "Secure", "Path=/"]) assert.ok(cookie.includes(flag));
    assert.ok(!cookie.includes("Domain="));
    const token = cookie.split(";")[0].split("=")[1];
    const stored = app.store.db.prepare("SELECT token FROM sessions").get() as {token: string};
    assert.equal(stored.token, digest(token)); assert.notEqual(stored.token, token);
    assert.ok(!app.store.account("owner")!.password.includes(account.password));
    assert.equal((await post("/api/sync", "not json", "application/json", config.origin, cookie.split(";")[0])).status, 400);
    assert.equal((await post("/api/login", JSON.stringify({username: "owner", password: "x".repeat(5000)}))).status, 413);
  } finally {
    await new Promise<void>(resolve => app.server.close(() => resolve())); app.store.close();
    rmSync(directory, {recursive: true, force: true});
  }
});

test("LAN HTTP requires explicit private-address opt-in and proxy cookie security ignores forwarded headers", () => {
  assert.throws(() => readConfig({NODE_ENV: "production"}));
  assert.throws(() => readConfig({APP_ORIGIN: "http://192.168.50.10:8185"}));
  assert.equal(readConfig({APP_ORIGIN: "http://192.168.50.10:8185", ALLOW_INSECURE_HTTP: "true"}).secure, false);
  assert.throws(() => readConfig({APP_ORIGIN: "http://example.com", ALLOW_INSECURE_HTTP: "true"}));
  assert.throws(() => readConfig({APP_ORIGIN: "https://example.com/path"}));
  assert.throws(() => readConfig({APP_ORIGIN: "https://user@example.com"}));
  assert.throws(() => readConfig({PORT: "0"}));
  assert.throws(() => readConfig({PORT: "65536"}));
  assert.equal(readConfig({APP_ORIGIN: "https://meal.example.ts.net"}).secure, true);
  assert.equal(readConfig({}).ollamaUrl, "");
});

test("current and legacy JSON backups restore atomically without importing credentials or resetting existing data", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "meal-plan-app-restore-"));
  const store = new Store(directory);
  const cell = (value: unknown) => ({value, stamp: 1, actor: "test"});
  try {
    store.writeCells({"pref:budget": {...cell(80), stamp: Date.now() + 10000}, "pref:store": cell("Existing store")});
    const legacy = {app: "NeatEat Personal", version: 1, cells: {"pref:budget": cell(50), "pantry:removed": cell(null)}};
    assert.equal(store.restore(legacy), 2);
    assert.equal(store.readCells()["pref:budget"].value, 50);
    assert.equal(store.readCells()["pref:store"].value, "Existing store");
    assert.equal(store.readCells()["pantry:removed"].value, null);
    const before = store.readCells();
    assert.throws(() => store.restore({...legacy, cells: {"pref:budget": cell(20), "account:admin": cell("invalid")}}));
    assert.deepEqual(store.readCells(), before);
    assert.throws(() => store.restore({...legacy, cells: {"pref:budget": cell(-5)}}));
    const backup = JSON.parse(readFileSync(store.backup(), "utf8"));
    assert.equal(backup.app, "Home Planner");
    assert.deepEqual(backupValues(backup)["pref:budget"], 50);
    store.close();
    const reopened = new Store(directory);
    assert.equal(reopened.readCells()["pref:budget"].value, 50); reopened.close();
  } finally { try {store.close();} catch {} rmSync(directory, {recursive: true, force: true}); }
});
