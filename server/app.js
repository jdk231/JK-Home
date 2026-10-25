import express from 'express';
import { randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DateTime } from 'luxon';
import { COLORS, validateEvent, localFeed, validateFeed } from './calendar.js';
import { downloadFeed, normalizeFeedUrl } from './feed.js';
import { readAuthConfig } from './config.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sessionCookie = 'calendar_app_session';
function fail(message, status = 400) { const error = new Error(message); error.status = status; throw error; }
function text(value, max = 100) { return String(value || '').trim().slice(0, max); }
function color(value) { if (!COLORS.includes(value)) fail('Choose a calendar color.'); return value; }
export function expandInWorker(text, from, to) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./calendar-worker.js', import.meta.url), { workerData: { text, from, to }, resourceLimits: { maxOldGenerationSizeMb: 128 } });
    const timer = setTimeout(() => { worker.terminate(); reject(new Error('Calendar took too long to process. Try a smaller calendar.')); }, 10000);
    worker.once('message', result => { clearTimeout(timer); worker.terminate(); result.error ? reject(new Error(result.error)) : resolve(result.events); });
    worker.once('error', () => { clearTimeout(timer); reject(new Error('Unable to process this calendar. Check its format or size.')); });
    worker.once('exit', code => { clearTimeout(timer); if (code !== 0) reject(new Error('Calendar processing stopped before completion.')); });
  });
}

export function createApp(store, options = {}) {
  const app = express();
  const { password, cookieSecure } = options.authorize ? {} : readAuthConfig({
    APP_PASSWORD: options.password ?? process.env.APP_PASSWORD,
    COOKIE_SECURE: options.cookieSecure ?? process.env.COOKIE_SECURE,
  });
  const downloader = options.downloader || downloadFeed;
  const expand = options.expand || expandInWorker;
  const sessions = new Map(); const attempts = new Map(); const cache = new Map();
  let syncing = null; let lastRefresh = 0;
  process.env.TZ = store.settings().timezone;
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    if (options.authorize) return next();
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" });
    next();
  });
  app.use(express.json({ limit: '6mb' }));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!options.authorize && !['GET', 'HEAD'].includes(req.method) && req.headers.origin) {
      let origin; try { origin = new URL(req.headers.origin); } catch { return res.status(403).json({ error: 'Invalid request origin.' }); }
      if (origin.host !== req.headers.host) return res.status(403).json({ error: 'Request must come from this calendar.' });
    }
    next();
  });
  const authorized = req => {
    if (options.authorize) return options.authorize(req);
    const token = req.headers.cookie?.split(';').map(c => c.trim()).find(c => c.startsWith(`${sessionCookie}=`))?.slice(sessionCookie.length + 1);
    const expires = sessions.get(token);
    return expires && expires > Date.now();
  };
  app.get('/api/health', (_req, res) => { store.db.prepare('SELECT 1').get(); res.json({ status: 'ok' }); });
  app.get('/api/auth', (req, res) => res.json({ required: true, authenticated: !!authorized(req) }));
  app.post('/api/login', (req, res) => {
    if (options.authorize) return res.status(404).json({ error: 'Sign in through J&K Home.' });
    const key = req.socket.remoteAddress;
    const attempt = attempts.get(key) || { count: 0, reset: Date.now() + 60000 };
    if (attempt.reset < Date.now()) { attempt.count = 0; attempt.reset = Date.now() + 60000; }
    if (++attempt.count > 10) return res.status(429).json({ error: 'Too many attempts. Try again in a minute.' });
    attempts.set(key, attempt);
    const hash = val => createHash('sha256').update(String(val || '')).digest();
    if (!timingSafeEqual(hash(req.body?.password), hash(password))) return res.status(401).json({ error: 'That password did not match.' });
    for (const [token, expires] of sessions) if (expires < Date.now()) sessions.delete(token);
    const token = randomUUID(); sessions.set(token, Date.now() + 30 * 86400000);
    res.setHeader('Set-Cookie', `${sessionCookie}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${cookieSecure || req.secure ? '; Secure' : ''}`);
    res.json({ ok: true });
  });
  app.use('/api', (req, res, next) => authorized(req) ? next() : res.status(401).json({ error: 'Enter your home password to continue.' }));
  app.get('/api/state', (_req, res) => res.json({ settings: store.settings(), calendars: store.publicCalendars(), tasks: store.items('task'), lists: store.items('list') }));
  app.put('/api/settings', (req, res) => {
    const input = req.body;
    if (!text(input.household, 60)) fail('Add a name for your home.');
    if (typeof input.timezone !== 'string' || input.timezone.length > 100 || !DateTime.now().setZone(input.timezone).isValid) fail('Enter a valid time zone, such as America/Chicago.');
    if (![0, 1].includes(input.weekStart) || !['day', 'three-day', 'week', 'month', 'agenda'].includes(input.defaultView)) fail('Choose valid display settings.');
    const settings = { household: text(input.household, 60), timezone: input.timezone, weekStart: input.weekStart, clock24: !!input.clock24, defaultView: input.defaultView };
    store.db.prepare('UPDATE settings SET data=? WHERE id=1').run(JSON.stringify(settings));
    process.env.TZ = settings.timezone; cache.clear(); res.json(settings);
  });
  const validateCalendar = body => {
    const name = text(body.name, 60); if (!name) fail('Add a calendar name.');
    return { name, color: color(body.color) };
  };
  const checkFeed = async feed => {
    validateFeed(feed);
    const now = DateTime.now();
    await expand(feed, now.startOf('month').toISO(), now.plus({ months: 1 }).endOf('month').toISO());
  };
  app.post('/api/calendars', async (req, res) => {
    if (store.calendars().length >= 32) fail('You can add up to 32 calendars.');
    const { name, color } = validateCalendar(req.body);
    const kind = req.body.kind;
    if (!['local', 'apple', 'google', 'ics'].includes(kind)) fail('Choose a calendar type.');
    let url = null; let feed = null;
    if (kind !== 'local') {
      if (req.body.url) { url = normalizeFeedUrl(req.body.url); feed = await downloader(url); }
      else if (kind === 'ics') feed = req.body.feed;
      else fail('Paste a calendar subscription link.');
      await checkFeed(feed);
    }
    const id = randomUUID();
    store.db.prepare('INSERT INTO calendars (id,name,color,kind,url,feed,lastSync) VALUES (?,?,?,?,?,?,?)').run(id, name, color, kind, url, feed, feed ? new Date().toISOString() : null);
    res.status(201).json(store.publicCalendars().find(c => c.id === id));
  });
  app.put('/api/calendars/:id', (req, res) => {
    if (!store.calendar(req.params.id)) fail('Calendar not found.', 404);
    const data = validateCalendar(req.body);
    store.db.prepare('UPDATE calendars SET name=?,color=?,enabled=? WHERE id=?').run(data.name, data.color, req.body.enabled === false ? 0 : 1, req.params.id);
    res.json({ ok: true });
  });
  app.delete('/api/calendars/:id', (req, res) => {
    if (!store.calendar(req.params.id)) fail('Calendar not found.', 404);
    store.db.prepare('DELETE FROM calendars WHERE id=?').run(req.params.id); cache.clear(); res.json({ ok: true });
  });
  async function syncFeeds() {
    if (syncing) return syncing;
    syncing = (async () => {
      for (const calendar of store.calendars().filter(c => c.url)) {
        try {
          const feed = await downloader(calendar.url); await checkFeed(feed);
          store.db.prepare('UPDATE calendars SET feed=?,lastSync=?,lastError=NULL WHERE id=?').run(feed, new Date().toISOString(), calendar.id);
        } catch {
          // Never return network errors that may contain a private subscription URL.
          store.db.prepare('UPDATE calendars SET lastError=? WHERE id=?').run('Could not refresh. Check the sharing link or provider connection. Your last saved events are still available.', calendar.id);
        }
      }
      cache.clear(); lastRefresh = Date.now();
    })().finally(() => { syncing = null; });
    return syncing;
  }
  app.post('/api/sync', async (_req, res) => {
    if (Date.now() - lastRefresh < 10000) return res.json({ calendars: store.publicCalendars() });
    await syncFeeds(); res.json({ calendars: store.publicCalendars() });
  });
  app.get('/api/events', async (req, res) => {
    const from = DateTime.fromISO(req.query.from, { zone: store.settings().timezone });
    const to = DateTime.fromISO(req.query.to, { zone: store.settings().timezone });
    if (!from.isValid || !to.isValid || to <= from || to.diff(from, 'days').days > 93) fail('Choose a date range of up to 93 days.');
    const events = []; const errors = [];
    for (const calendar of store.calendars().filter(c => c.enabled)) {
      try {
        const local = calendar.kind === 'local';
        const data = local ? store.localEvents().filter(e => e.calendarId === calendar.id) : [];
        const feed = local ? localFeed(data) : calendar.feed;
        if (!feed) continue;
        const key = `${calendar.id}:${from.toISO()}:${to.toISO()}`;
        let entry = cache.get(key);
        if (!entry || entry.feed !== feed) {
          entry = { feed, events: await expand(feed, from.toISO(), to.toISO()) };
          if (cache.size > 64) cache.clear(); cache.set(key, entry);
        }
        for (const event of entry.events) {
          const localId = local ? data.find(d => event.id.startsWith(`${d.id}:`))?.id : null;
          events.push({ ...event, id: `${calendar.id}:${event.id}`, calendarId: calendar.id, localId, readOnly: !local });
        }
      } catch { errors.push({ calendarId: calendar.id, error: 'This calendar could not be displayed. Try refreshing it or importing it again.' }); }
    }
    res.json({ events: events.sort((a, b) => a.start.localeCompare(b.start)), errors });
  });
  const saveEvent = (req, res, updating = false) => {
    const calendar = store.calendar(req.body.calendarId);
    if (!calendar || calendar.kind !== 'local') fail('Choose a local calendar to save this event.');
    const existing = updating && store.localEvents().find(e => e.id === req.params.id);
    if (updating && !existing) fail('Event not found.', 404);
    const data = { ...validateEvent(req.body, store.settings().timezone), createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
    const id = updating ? req.params.id : randomUUID();
    store.db.prepare('INSERT INTO events (id,calendarId,data) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET calendarId=excluded.calendarId,data=excluded.data').run(id, calendar.id, JSON.stringify(data));
    cache.clear(); res.status(updating ? 200 : 201).json({ id, ...data, calendarId: calendar.id });
  };
  app.post('/api/events', (req, res) => saveEvent(req, res));
  app.put('/api/events/:id', (req, res) => saveEvent(req, res, true));
  app.delete('/api/events/:id', (req, res) => {
    if (!store.db.prepare('DELETE FROM events WHERE id=?').run(req.params.id).changes) fail('Event not found.', 404);
    cache.clear(); res.json({ ok: true });
  });
  app.get('/api/events/:id', (req, res) => {
    const event = store.localEvents().find(e => e.id === req.params.id);
    if (!event) fail('Event not found.', 404); res.json(event);
  });
  app.get('/api/export', (_req, res) => res.type('text/calendar').attachment('calendar-app.ics').send(localFeed(store.localEvents())));
  app.post('/api/items', (req, res) => {
    const kind = req.body.kind;
    if (!['task', 'list'].includes(kind) || !text(req.body.title, 200)) fail('Add a task or list item.');
    const calendarId = req.body.calendarId || '';
    if (calendarId && !store.calendar(calendarId)) fail('Choose a valid calendar.');
    const data = { title: text(req.body.title, 200), done: false, calendarId };
    const id = randomUUID(); store.db.prepare('INSERT INTO items VALUES (?,?,?)').run(id, kind, JSON.stringify(data)); res.status(201).json({ id, ...data });
  });
  app.put('/api/items/:id', (req, res) => {
    const row = store.db.prepare('SELECT * FROM items WHERE id=?').get(req.params.id); if (!row) fail('Item not found.', 404);
    const data = { ...JSON.parse(row.data), done: !!req.body.done };
    store.db.prepare('UPDATE items SET data=? WHERE id=?').run(JSON.stringify(data), row.id); res.json({ id: row.id, ...data });
  });
  app.delete('/api/items/:id', (req, res) => { store.db.prepare('DELETE FROM items WHERE id=?').run(req.params.id); res.json({ ok: true }); });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
  if (!options.authorize) {
  app.use(express.static(path.join(root, 'dist'), { index: false, maxAge: '1h' }));
  app.get('/{*splat}', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(root, 'dist', 'index.html')); });
  }
  app.use((error, _req, res, _next) => {
    const status = error.status || 400;
    res.status(status).json({ error: status === 413 ? 'File is too large. Maximum size is 5 MB.' : (error.code || error.message?.includes('https://')) ? 'Unable to complete the request. Check your calendar link and try again.' : error.message || 'Unable to complete the request.' });
  });
  return { app, syncFeeds };
}
