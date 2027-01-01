import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import { build } from 'esbuild';
import electronPath from 'electron';

async function buildMain() {
  const common = {
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'],
    target: 'node20', sourcemap: true, logLevel: 'warning'
  };
  await build({ ...common, entryPoints: ['src/main/index.js'], outfile: 'dist/main/index.cjs' });
  await build({ ...common, entryPoints: ['src/preload/index.js'], outfile: 'dist/preload/index.cjs' });
}

await buildMain();
const server = await createServer({ configFile: 'vite.config.mjs' });
await server.listen();
const url = server.resolvedUrls?.local?.[0] || 'http://localhost:5173/';
console.log('[dev] renderer at', url);

const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;
const child = spawn(electronPath, ['.'], {
  stdio: 'inherit',
  env: { ...cleanEnv, NEAR_CLIENT_DEV_URL: url }
});
child.on('exit', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
