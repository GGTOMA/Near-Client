// Запускает уже готовое приложение (без пересборки):
// сначала развёрнутую копию с рабочего стола, затем out/NearClient-win32-x64.
// Использование: npm run launch
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exeName = 'NearClient.exe';

function desktopDir() {
  const override = process.env.NEAR_CLIENT_DESKTOP_DIR || process.env.NLAUNCHER_DESKTOP_DIR;
  if (override) return override;
  const home = os.homedir();
  const candidates = [
    path.join(home, 'Desktop'),
    path.join(home, 'OneDrive', 'Desktop'),
    path.join(home, 'Рабочий стол')
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

const deployedDir = process.env.NEAR_CLIENT_DEPLOY_DIR || process.env.NLAUNCHER_DEPLOY_DIR || path.join(desktopDir(), 'Near Client');
const candidates = [
  path.join(deployedDir, exeName),
  path.join(root, 'out', 'NearClient-win32-x64', exeName)
];
const exe = candidates.find((p) => fs.existsSync(p));
if (!exe) {
  console.error('Near Client ещё не собран. Выполните: npm run deploy');
  process.exit(1);
}

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE; // иначе Electron запустится как Node.js
const child = spawn(exe, [], {
  cwd: path.dirname(exe),
  detached: true,
  stdio: 'ignore',
  env
});
child.unref();
console.log('Запущено: ' + exe);
