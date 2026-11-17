import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync, renameSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { cellValueSchema } from "../lib/validation";
import type { Cells } from "../lib/model";
import { backupValues } from "../lib/backup";

export type Account = { id: string; username: string; name: string; password: string; role: "admin" | "member" };
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export class Store {
  db: DatabaseSync;
  household: string;
  constructor(public directory: string) {
    mkdirSync(directory, {recursive: true, mode: 0o700});
    this.db = new DatabaseSync(path.join(directory, "kitchen.sqlite"));
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','member')));
      CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS records (key TEXT PRIMARY KEY, value TEXT NOT NULL, stamp INTEGER NOT NULL, actor TEXT NOT NULL);
      PRAGMA user_version=1;`);
    this.household = this.getMeta("household") || randomUUID();
    this.setMeta("household", this.household);
  }
  transaction<T>(run: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try { const result = run(); this.db.exec("COMMIT"); return result; }
    catch (e) { this.db.exec("ROLLBACK"); throw e; }
  }
  getMeta(key: string): string { return (this.db.prepare("SELECT value FROM meta WHERE key=?").get(key)?.value as string) || ""; }
  setMeta(key: string, value: string) { this.db.prepare("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, value); }
  accountCount() { return Number(this.db.prepare("SELECT COUNT(*) AS n FROM accounts").get()!.n); }
  account(username: string) { return this.db.prepare("SELECT * FROM accounts WHERE username=?").get(username) as Account | undefined; }
  accounts() { return this.db.prepare("SELECT id,username,name,role FROM accounts ORDER BY name").all(); }
  addAccount(username: string, name: string, password: string, role: Account["role"]) {
    const id = randomUUID();
    this.db.prepare("INSERT INTO accounts(id,username,name,password,role) VALUES(?,?,?,?,?)").run(id, username, name, password, role);
    return this.account(username)!;
  }
  changePassword(id: string, password: string) {
    this.transaction(() => {
      this.db.prepare("UPDATE accounts SET password=? WHERE id=?").run(password, id);
      this.db.prepare("DELETE FROM sessions WHERE account_id=?").run(id);
    });
  }
  newSession(accountId: string) {
    const token = randomBytes(32).toString("base64url"), expires = Date.now() + 30 * 86400_000;
    this.db.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now());
    this.db.prepare("INSERT INTO sessions(token,account_id,expires) VALUES(?,?,?)").run(digest(token), accountId, expires);
    return {token, expires};
  }
  session(token: string) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
    return this.db.prepare("SELECT a.* FROM accounts a JOIN sessions s ON s.account_id=a.id WHERE s.token=? AND s.expires>?").get(digest(token), Date.now()) as Account | undefined;
  }
  removeSession(token: string) { this.db.prepare("DELETE FROM sessions WHERE token=?").run(digest(token)); }
  readCells(): Cells {
    const rows = this.db.prepare("SELECT key,value,stamp,actor FROM records").all() as {key: string; value: string; stamp: number; actor: string}[];
    return Object.fromEntries(rows.map(r => [r.key, {value: JSON.parse(r.value), stamp: r.stamp, actor: r.actor}]));
  }
  writeCells(cells: Cells) {
    for (const [key, cell] of Object.entries(cells)) {
      if (!/^(pref|recipe|pantry|slot|checked|grocery|shopping|price|expense):/.test(key) || key.length > 240 || !cellValueSchema(key).safeParse(cell.value).success) throw new Error(`Invalid record: ${key}`);
    }
    const upsert = this.db.prepare(`INSERT INTO records(key,value,stamp,actor) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,stamp=excluded.stamp,actor=excluded.actor WHERE excluded.stamp>records.stamp OR (excluded.stamp=records.stamp AND excluded.actor>records.actor)`);
    this.transaction(() => { for (const [key, cell] of Object.entries(cells)) upsert.run(key, JSON.stringify(cell.value), cell.stamp, cell.actor); });
  }
  backup(now = new Date()) {
    const folder = path.join(this.directory, "backups");
    mkdirSync(folder, {recursive: true, mode: 0o700});
    const name = `kitchen-${now.toISOString().slice(0, 10)}.json`, target = path.join(folder, name);
    writeFileSync(`${target}.tmp`, JSON.stringify({app: "J&K Home", version: 1, exportedAt: now.toISOString(), cells: this.readCells()}), {mode: 0o600});
    renameSync(`${target}.tmp`, target);
    const files = readdirSync(folder).filter(f => /^kitchen-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse();
    for (const old of files.slice(30)) unlinkSync(path.join(folder, old));
    return target;
  }
  restore(input: unknown) {
    const values = backupValues(input);
    const latest = (this.db.prepare("SELECT COALESCE(MAX(stamp),0) AS stamp FROM records").get() as {stamp: number}).stamp;
    const stamp = Math.max(Date.now(), latest) + 1;
    if (!Number.isSafeInteger(stamp)) throw new Error("Stored timestamps cannot be safely merged. Restore a full database backup instead.");
    const actor = randomUUID();
    this.writeCells(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, {value, stamp, actor}])));
    return Object.keys(values).length;
  }
  close() { this.db.close(); }
}
