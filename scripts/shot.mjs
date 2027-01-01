// Usage: node scripts/shot.mjs --route=/versions --out=shots/versions.png [--width=1360] [--height=860] [--delay=1900] [--no-build]
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import electronPath from 'electron';

const args = {};
for (const a of process.argv.slice(2)) {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  if (m) args[m[1]] = m[2] ?? '1';
}
const route = args.route || '/';
const out = args.out || 'shots/shot.png';
const width = args.width || '1360';
const height = args.height || '860';
const scroll = args.scroll || '0';

if (!args['no-build']) {
  const { build } = await import('esbuild');
  const common = { bundle: true, platform: 'node', format: 'cjs', external: ['electron'], target: 'node20', logLevel: 'warning' };
  await build({ ...common, entryPoints: ['src/main/index.js'], outfile: 'dist/main/index.cjs' });
  await build({ ...common, entryPoints: ['src/preload/index.js'], outfile: 'dist/preload/index.cjs' });
  await new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { stdio: 'inherit' });
    p.on('exit', (code) => code === 0 ? resolve() : reject(new Error('vite build failed: ' + code)));
  });
}

fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const tmpRoot = path.resolve('.tmp');
const userData = path.join(tmpRoot, 'shot-userdata');
const dataDir = path.join(tmpRoot, 'shot-data');
fs.mkdirSync(userData, { recursive: true });
fs.mkdirSync(dataDir, { recursive: true });

const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;
if (args.delay) cleanEnv.NEAR_CLIENT_SHOT_DELAY = String(args.delay);
const child = spawn(electronPath, [
  '--no-sandbox',
  '--user-data-dir=' + userData,
  '.',
  '--shot=' + out,
  '--route=' + route,
  '--width=' + width,
  '--height=' + height
], {
  stdio: 'inherit',
  env: { ...cleanEnv, NEAR_CLIENT_SHOT: '1', NEAR_CLIENT_DATA_DIR: dataDir, NEAR_CLIENT_SHOT_SCROLL: String(scroll) }
});
const timer = setTimeout(() => { try { child.kill(); } catch {} }, 60000);
child.on('exit', (code) => { clearTimeout(timer); process.exit(code ?? 0); });
