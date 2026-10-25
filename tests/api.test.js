import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openStore } from '../server/db.js';
import { createApp } from '../server/app.js';

test('API persists local events, imports ICS, retains feeds on sync failure, and protects writes', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'calendar-app-test-'));
  let store = openStore(directory); let failSync = false;
  const feed = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:imported\r\nSUMMARY:Imported appointment\r\nDTSTART:20261019T150000Z\r\nDTEND:20261019T160000Z\r\nEND:VEVENT\r\nEND:VCALENDAR';
  const { app, syncFeeds } = createApp(store, { password: 'test-home-password', downloader: async () => { if (failSync) throw new Error('offline'); return feed; } });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const request = async (url, method = 'GET', body, extra = {}) => {
    const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie, ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, headers: response.headers, data: response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text() };
  };
  try {
    assert.equal((await request('/api/state')).status, 401);
    const login = await request('/api/login', 'POST', { password: 'test-home-password' });
    assert.equal(login.status, 200); cookie = login.headers.get('set-cookie').split(';')[0];
    const initial = await request('/api/state'); const localId = initial.data.calendars[0].id;
    assert.equal((await request('/api/settings', 'PUT', { ...initial.data.settings, defaultView: 'day' })).status, 200);
    assert.equal((await request('/api/state')).data.settings.defaultView, 'day');
    assert.equal((await request('/api/settings', 'PUT', { ...initial.data.settings, defaultView: 'three-day' })).status, 200);
    assert.equal((await request('/api/state')).data.settings.defaultView, 'three-day');
    const created = await request('/api/events', 'POST', { title: 'Family dinner', calendarId: localId, start: '2026-10-19T18:00', end: '2026-10-19T19:00', repeat: 'none', allDay: false });
    assert.equal(created.status, 201);
    const imported = await request('/api/calendars', 'POST', { name: 'Google', color: 'blue', kind: 'google', url: 'https://example.com/private.ics' });
    assert.equal(imported.status, 201); assert.equal('url' in imported.data, false);
    const events = await request('/api/events?from=2026-10-19&to=2026-10-26');
    assert.equal(events.status, 200); assert.equal(events.data.events.length, 2); assert.deepEqual(events.data.errors, []);
    assert.equal(events.data.events.find(e => e.title === 'Family dinner').localId, created.data.id);
    assert.equal(events.data.events.find(e => e.title === 'Imported appointment').readOnly, true);
    assert.equal((await request('/api/events', 'POST', { ...created.data, calendarId: imported.data.id })).status, 400);
    assert.equal((await request('/api/events', 'POST', created.data, { Origin: 'http://other-host.invalid' })).status, 403);
    assert.equal((await request('/api/events?from=2026-01-01&to=2026-12-31')).status, 400);
    failSync = true; await syncFeeds();
    const afterFailure = await request('/api/state');
    assert.match(afterFailure.data.calendars.find(c => c.id === imported.data.id).lastError, /last saved events/);
    assert.equal((await request('/api/events?from=2026-10-19&to=2026-10-26')).data.events.length, 2);
    const task = await request('/api/items', 'POST', { kind: 'task', title: 'Water plants', calendarId: localId });
    assert.equal(task.status, 201); assert.equal((await request(`/api/items/${task.data.id}`, 'PUT', { done: true })).data.done, true);
    assert.match((await request('/api/export')).data, /Family dinner/);
    await new Promise(resolve => server.close(resolve)); store.close(); store = openStore(directory);
    assert.equal(store.localEvents().length, 1); assert.equal(store.items('task')[0].done, true);
    assert.equal(store.calendars().length, 2);
    assert.equal(store.settings().defaultView, 'three-day');
  } finally {
    await new Promise(resolve => server.close(resolve)); store.close(); rmSync(directory, { recursive: true, force: true });
  }
});
