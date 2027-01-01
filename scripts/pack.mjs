import { packager } from '@electron/packager';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const outDir = path.join(root, 'out');
const icon = path.join(root, 'build', 'icon.ico');

if (!fs.existsSync(icon)) {
  console.error('Не найден build/icon.ico — сначала соберите иконку.');
  process.exit(1);
}

// Everything the app needs at runtime is already bundled into dist/ by
// esbuild + Vite, so node_modules and all development folders are excluded.
const ignore = [
  /^\/(node_modules|research|shots|docs|scripts|out|\.tmp|\.git|build|site)(\/|$)/,
  /^\/(README\.md|shot-debug\.log|vite\.config\.mjs|\.gitignore|package-lock\.json|(?:Near Client|NearClient)\.lnk|(?:NearClient|NLauncher)\.cmd)$/
];

const started = Date.now();
console.log('Сборка Near Client ' + pkg.version + ' -> ' + outDir);
const paths = await packager({
  dir: root,
  out: outDir,
  name: 'NearClient',
  executableName: 'NearClient',
  appVersion: pkg.version,
  platform: 'win32',
  arch: 'x64',
  icon,
  asar: true,
  prune: false,
  overwrite: true,
  quiet: false,
  extraResource: [icon],
  win32metadata: {
    CompanyName: 'Near Client',
    FileDescription: 'Near Client — лаунчер Minecraft',
    ProductName: 'Near Client',
    InternalName: 'NearClient',
    OriginalFilename: 'NearClient.exe'
  },
  ignore
});

for (const p of paths) {
  let size = 0;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else { try { size += fs.statSync(full).size; } catch {} }
    }
  };
  walk(p);
  console.log('Готово: ' + p + ' (' + (size / 1048576).toFixed(1) + ' МБ)');
}
console.log('Время сборки: ' + Math.round((Date.now() - started) / 1000) + ' с');
