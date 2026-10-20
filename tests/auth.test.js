import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openStore } from '../server/db.js';
import { createApp } from '../server/app.js';
import { readAuthConfig } from '../server/config.js';

const password = 'test-only-home-password';

async function start(t, cookieSecure = false) {
  const directory = mkdtempSync(path.join(tmpdir(), 'calendar-app-auth-'));
  const store = openStore(directory);
  const { app } = createApp(store, { password, cookieSecure });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    store.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return (url, options) => fetch(base + url, options);
}

test('authentication configuration rejects absent, blank, short, or invalid settings', () => {
  for (const value of [undefined, '', '   ', 'short', '            ', 'x'.repeat(1025)]) {
    assert.throws(() => readAuthConfig({ APP_PASSWORD: value }), /Set APP_PASSWORD/);
  }
  assert.throws(() => readAuthConfig({ APP_PASSWORD: password, COOKIE_SECURE: 'yes' }), /COOKIE_SECURE/);
  assert.deepEqual(readAuthConfig({ APP_PASSWORD: password }), { password, cookieSecure: false });
  assert.equal(readAuthConfig({ APP_PASSWORD: password, COOKIE_SECURE: 'true' }).cookieSecure, true);
  assert.equal(readAuthConfig({ APP_PASSWORD: password, COOKIE_SECURE: 'false' }).cookieSecure, false);
  // Passwords are validated without silently changing the value used at login.
  assert.equal(readAuthConfig({ APP_PASSWORD: ` ${password} ` }).password, ` ${password} `);
});

test('health is public while calendar data, exports, and writes require login', async t => {
  const request = await start(t);
  assert.equal((await request('/api/health')).status, 200);
  assert.deepEqual(await (await request('/api/auth')).json(), { required: true, authenticated: false });
  for (const url of ['/api/state', '/api/events', '/api/export']) {
    assert.equal((await request(url)).status, 401);
  }
  for (const url of ['/api/events', '/api/calendars', '/api/items', '/api/sync']) {
    assert.equal((await request(url, { method: 'POST' })).status, 401);
  }
  const failed = await request('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'wrong' }) });
  assert.equal(failed.status, 401);
  assert.equal(failed.headers.has('set-cookie'), false);
  const loggedIn = await request('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' }, body: JSON.stringify({ password }) });
  const cookie = loggedIn.headers.get('set-cookie');
  assert.equal(loggedIn.status, 200);
  assert.match(cookie, /HttpOnly; SameSite=Strict; Path=\//);
  assert.doesNotMatch(cookie, /; Secure/);
  assert.equal((await request('/api/state', { headers: { Cookie: cookie.split(';')[0] } })).status, 200);
  assert.equal((await request('/api/state', { headers: { Cookie: 'calendar_app_session=forged' } })).status, 401);
});

test('HTTPS configuration marks session cookies Secure behind a reverse proxy', async t => {
  const request = await start(t, true);
  const response = await request('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie'), /; Secure$/);
});

test('repeated login failures are rate limited even when the next password is correct', async t => {
  const request = await start(t);
  for (let attempt = 0; attempt < 10; attempt++) {
    const response = await request('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'wrong' }) });
    assert.equal(response.status, 401);
  }
  const response = await request('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
  assert.equal(response.status, 429);
  assert.equal(response.headers.has('set-cookie'), false);
});
