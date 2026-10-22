import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { readdirSync,copyFileSync } from 'node:fs';
const tests=readdirSync('kitchen/tests').filter(file=>file.endsWith('.test.ts'));
await build({entryPoints:[...tests.map(file=>`kitchen/tests/${file}`),'tests/combined.test.ts','server/calendar-worker.js'],outdir:'.test-build',outbase:'.',bundle:true,packages:'external',platform:'node',target:'node24',format:'esm'});
copyFileSync('.test-build/server/calendar-worker.js','.test-build/tests/calendar-worker.js');
const result=spawnSync(process.execPath,['--test',...readdirSync('tests').filter(file=>file.endsWith('.test.js')).map(file=>`tests/${file}`),...tests.map(file=>`.test-build/kitchen/tests/${file.replace(/\.ts$/,'.js')}`),'.test-build/tests/combined.test.js'],{stdio:'inherit'});
process.exitCode=result.status??1;
