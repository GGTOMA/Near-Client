import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';

mkdirSync('dist/main', { recursive: true });
mkdirSync('dist/preload', { recursive: true });

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['electron'],
  target: 'node20',
  sourcemap: true,
  logLevel: 'info'
};

await build({ ...common, entryPoints: ['src/main/index.js'], outfile: 'dist/main/index.cjs' });
await build({ ...common, entryPoints: ['src/preload/index.js'], outfile: 'dist/preload/index.cjs' });
console.log('main + preload built');
