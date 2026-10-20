import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export function openStore(directory) {
  mkdirSync(directory, { recursive: true });
  const databasePath = path.join(directory, 'calendar-app.sqlite');
  const legacyPath = path.join(directory, 'hearth.sqlite');
  if (!existsSync(databasePath) && existsSync(legacyPath)) {
    // VACUUM INTO takes a consistent snapshot, including any uncheckpointed WAL.
    // Leave the original file as a recovery copy when upgrading existing installs.
    const migrationPath = path.join(directory, `.calendar-app-migration-${randomUUID()}.sqlite`);
    try {
      const legacy = new DatabaseSync(legacyPath);
      try { legacy.prepare('VACUUM INTO ?').run(migrationPath); } finally { legacy.close(); }
      renameSync(migrationPath, databasePath);
    } finally { rmSync(migrationPath, { force: true }); }
  }
  const db = new DatabaseSync(databasePath);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id=1), data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS calendars (id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL,
      kind TEXT NOT NULL, url TEXT, feed TEXT, enabled INTEGER NOT NULL DEFAULT 1,
      lastSync TEXT, lastError TEXT);
    CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, calendarId TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL);
  `);
  if (!db.prepare('SELECT id FROM settings WHERE id=1').get()) {
    const timezone = process.env.TZ || 'America/Chicago';
    db.prepare('INSERT INTO settings VALUES (1, ?)').run(JSON.stringify({ household: 'Our home', timezone, weekStart: 1, clock24: false, defaultView: 'week' }));
    db.prepare('INSERT INTO calendars (id, name, color, kind) VALUES (?, ?, ?, ?)').run(randomUUID(), 'Family', 'sage', 'local');
  }
  return {
    db,
    settings: () => JSON.parse(db.prepare('SELECT data FROM settings WHERE id=1').get().data),
    calendars: () => db.prepare('SELECT * FROM calendars ORDER BY rowid').all(),
    calendar: id => db.prepare('SELECT * FROM calendars WHERE id=?').get(id),
    publicCalendars: () => db.prepare('SELECT id,name,color,kind,enabled,lastSync,lastError FROM calendars ORDER BY rowid').all().map(c => ({ ...c, enabled: !!c.enabled })),
    localEvents: () => db.prepare('SELECT id,calendarId,data FROM events').all().map(e => ({ ...JSON.parse(e.data), id: e.id, calendarId: e.calendarId })),
    items: kind => db.prepare('SELECT * FROM items WHERE kind=? ORDER BY rowid').all(kind).map(e => ({ ...JSON.parse(e.data), id: e.id })),
    close: () => db.close(),
  };
}
