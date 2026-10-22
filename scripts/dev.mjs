import { spawn } from 'node:child_process';
import { build } from 'esbuild';
await build({entryPoints:['server/main.ts','server/calendar-worker.js'],outdir:'.dev-build',bundle:true,packages:'external',platform:'node',target:'node24',format:'esm'});
const children = [
  spawn(process.execPath, ['--watch', '.dev-build/main.js'], { stdio: 'inherit', env: { ...process.env, APP_ORIGIN:process.env.APP_ORIGIN || 'http://localhost:5173', HOST:'127.0.0.1', PORT: '3001' } }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit' }),
];
let stopping = false;
function stop() { if (stopping) return; stopping = true; children.forEach(child => child.kill()); }
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach(child => child.on('exit', stop));
