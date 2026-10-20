import { openStore } from './db.js';
import { createApp } from './app.js';
import { readAuthConfig } from './config.js';

let auth;
try { auth = readAuthConfig(); }
catch (error) { console.error(error.message); process.exit(1); }
const store = openStore(process.env.DATA_DIR || './data');
const { app, syncFeeds } = createApp(store, auth);
const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Calendar App is ready at http://localhost:${port}`);
  syncFeeds();
});
const timer = setInterval(syncFeeds, 15 * 60 * 1000);
timer.unref();
let stopping = false;
function shutdown() {
  if (stopping) return; stopping = true;
  clearInterval(timer);
  server.close(() => { store.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
