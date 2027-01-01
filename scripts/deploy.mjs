// Разворачивает готовую сборку в удобное для запуска место:
//   • копирует out/NearClient-win32-x64 -> «Рабочий стол/Near Client»;
//   • создаёт ярлыки «Near Client» на рабочем столе и в меню «Пуск»;
//   • кладёт рядом «Как запустить.txt».
// Запуск: npm run deploy  (или node scripts/deploy.mjs --no-shortcuts).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const exeName = 'NearClient.exe';
const srcDir = path.join(root, 'out', 'NearClient-win32-x64');
const noShortcuts = process.argv.includes('--no-shortcuts');

function findDesktop() {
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

const desktop = findDesktop();
const deployDir = process.env.NEAR_CLIENT_DEPLOY_DIR || process.env.NLAUNCHER_DEPLOY_DIR || path.join(desktop, 'Near Client');
const exePath = path.join(deployDir, exeName);

function dirSizeMb(dir) {
  let size = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else { try { size += fs.statSync(full).size; } catch {} }
    }
  };
  try { walk(dir); } catch {}
  return (size / 1048576).toFixed(1);
}

function isRunning() {
  try {
    const r = spawnSync('tasklist', ['/FI', 'IMAGENAME eq ' + exeName, '/FO', 'CSV', '/NH'], {
      windowsHide: true,
      encoding: 'utf8',
      timeout: 8000
    });
    return /"NearClient\.exe"/i.test(r.stdout || '');
  } catch {
    return false;
  }
}

function mirrorDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const r = spawnSync('robocopy', [src, dest, '/MIR', '/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/NS', '/NC', '/R:2', '/W:1'], {
    windowsHide: true,
    encoding: 'utf8'
  });
  if (r.error) {
    // robocopy недоступен — копируем средствами Node.
    fs.cpSync(src, dest, { recursive: true, force: true });
    return;
  }
  if (r.status == null || r.status >= 8) {
    throw new Error('Не удалось обновить файлы (robocopy, код ' + r.status + ').');
  }
}

function psQuote(s) {
  return "'" + String(s).replace(/'/g, "''") + "'";
}

function createShortcuts(targetExe, workDir, shortcutPaths) {
  const ps = [
    "$ErrorActionPreference = 'Stop'",
    '$ws = New-Object -ComObject WScript.Shell',
    'foreach ($p in @(' + shortcutPaths.map(psQuote).join(', ') + ')) {',
    '  $dir = Split-Path -Parent $p',
    '  if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }',
    '  $lnk = $ws.CreateShortcut($p)',
    '  $lnk.TargetPath = ' + psQuote(targetExe),
    '  $lnk.WorkingDirectory = ' + psQuote(workDir),
    "  $lnk.IconLocation = " + psQuote(targetExe + ',0'),
    "  $lnk.Description = 'Near Client — лаунчер Minecraft'",
    '  $lnk.Save()',
    '}'
  ].join('\r\n');
  const encoded = Buffer.from(ps, 'utf16le').toString('base64');
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 30000
  });
  if (r.error || r.status !== 0) {
    const detail = r.error ? r.error.message : String(r.stderr || r.stdout || ('код ' + r.status)).trim();
    throw new Error('Не удалось создать ярлыки: ' + detail);
  }
}

const readmeTxt = `Near Client — лаунчер Minecraft
===============================

Запуск:  NearClient.exe  (или ярлык «Near Client» на рабочем столе / в меню «Пуск»).

Данные лаунчера (настройки, аккаунты, версии, Java, сборки) хранятся отдельно:
  %APPDATA%\\NearClient
Старый профиль %APPDATA%\\NLauncher не используется и не изменяется — его можно удалить вручную, если он больше не нужен.
Поэтому эту папку можно переносить или копировать целиком — это портативная сборка.

Обновить приложение из исходников:  npm run deploy   (в папке проекта)
Удалить: удалите эту папку и ярлыки «Near Client».
`;

function main() {
  console.log('Развёртывание Near Client ' + pkg.version);
  if (!fs.existsSync(path.join(srcDir, exeName))) {
    console.error('Сборка не найдена: ' + path.join(srcDir, exeName));
    console.error('Сначала выполните: npm run deploy  (или npm run pack).');
    process.exit(1);
  }
  if (isRunning()) {
    console.error('Near Client сейчас запущен. Закройте его и повторите npm run deploy.');
    process.exit(1);
  }

  console.log('Копирование: ' + srcDir + ' -> ' + deployDir);
  mirrorDir(srcDir, deployDir);
  fs.writeFileSync(path.join(deployDir, 'Как запустить.txt'), readmeTxt, 'utf8');

  let shortcutPaths = [];
  if (!noShortcuts) {
    const startMenu = path.join(
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
      'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Near Client.lnk'
    );
    shortcutPaths = [
      path.join(desktop, 'Near Client.lnk'),
      startMenu
    ];
    createShortcuts(exePath, deployDir, shortcutPaths);
  }

  console.log('');
  console.log('Готово: ' + exePath + '  (' + dirSizeMb(deployDir) + ' МБ)');
  console.log('Запуск: ярлык «Near Client» на рабочем столе, в меню «Пуск» или npm run launch');
  if (shortcutPaths.length) {
    console.log('Ярлыки:');
    for (const p of shortcutPaths) console.log('  ' + p);
  }
}

try {
  main();
} catch (e) {
  console.error((e && e.message) || String(e));
  process.exit(1);
}
