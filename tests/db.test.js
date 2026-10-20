import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openStore } from '../server/db.js';

test('renaming the app preserves existing settings and lists, including WAL data', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'calendar-app-upgrade-'));
  let store; let legacy;
  try {
    store = openStore(directory);
    const familyId = store.calendars()[0].id;
    store.db.prepare('INSERT INTO items VALUES (?,?,?)').run('task-before-upgrade', 'task', JSON.stringify({ title: 'Family task', calendarId: familyId, done: false }));
    store.close(); store = null;
    const currentPath = path.join(directory, 'calendar-app.sqlite');
    const legacyPath = path.join(directory, 'hearth.sqlite');
    renameSync(currentPath, legacyPath);
    legacy = new DatabaseSync(legacyPath);
    legacy.exec('PRAGMA journal_mode=WAL;');
    const settings = JSON.parse(legacy.prepare('SELECT data FROM settings WHERE id=1').get().data);
    legacy.prepare('UPDATE settings SET data=? WHERE id=1').run(JSON.stringify({ ...settings, household: 'Our existing family' }));
    assert.equal(existsSync(`${legacyPath}-wal`), true);

    store = openStore(directory);
    assert.equal(store.settings().household, 'Our existing family');
    assert.equal(store.items('task')[0].title, 'Family task');
    assert.equal(store.calendars()[0].id, familyId);
    assert.equal(existsSync(currentPath), true);
    assert.equal(existsSync(legacyPath), true);
    store.db.prepare('UPDATE items SET data=? WHERE id=?').run(JSON.stringify({ title: 'Family task', calendarId: familyId, done: true }), 'task-before-upgrade');
    store.close(); store = openStore(directory);
    assert.equal(store.items('task')[0].done, true, 'Later starts must use the renamed database rather than repeat the import');
  } finally {
    store?.close(); legacy?.close(); rmSync(directory, { recursive: true, force: true });
  }
});
