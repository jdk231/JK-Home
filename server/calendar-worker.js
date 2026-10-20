import { parentPort, workerData } from 'node:worker_threads';
import { expandFeed } from './calendar.js';
try { parentPort.postMessage({ events: expandFeed(workerData.text, workerData.from, workerData.to) }); }
catch (error) { parentPort.postMessage({ error: error.message }); }
