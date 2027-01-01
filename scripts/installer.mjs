import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const appDir = path.join(root, 'out', 'NearClient-win32-x64');
const exe = path.join(appDir, 'NearClient.exe');
const iss = path.join(root, 'build', 'installer.iss');
const outFile = path.join(root, 'out', 'NearClient-Setup-' + version + '.exe');

if (!fs.existsSync(exe)) {
  console.error('Нет ' + exe + ' — сначала выполните: npm run pack');
  process.exit(1);
}
if (!fs.existsSync(iss)) {
  console.error('Нет ' + iss + ' — файл сценария Inno Setup отсутствует');
  process.exit(1);
}

const src = fs.readFileSync(iss, 'utf8');
const defined = src.match(/#define\s+MyAppVersion\s+"([^"]+)"/);
if (!defined || defined[1] !== version) {
  console.error('Версия в build/installer.iss (' + (defined ? defined[1] : '?') + ') не совпадает с package.json (' + version + ')');
  process.exit(1);
}

const candidates = [
  process.env.INNO_SETUP_DIR && path.join(process.env.INNO_SETUP_DIR, 'ISCC.exe'),
  process.env.INNO_SETUP_DIR && path.join(process.env.INNO_SETUP_DIR, 'app', 'ISCC.exe'),
  path.join(root, '.tmp', 'inno605', 'app', 'ISCC.exe'),
  path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Inno Setup 6', 'ISCC.exe'),
  path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Inno Setup 6', 'ISCC.exe'),
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Inno Setup 6', 'ISCC.exe'),
  'ISCC.exe'
].filter(Boolean);
const iscc = candidates.find((p) => (p === 'ISCC.exe' ? true : fs.existsSync(p)));
if (!iscc) {
  console.error('Не найден ISCC.exe. Установите Inno Setup 6 (https://jrsoftware.org/isdl.php) или задайте INNO_SETUP_DIR.');
  process.exit(1);
}

const started = Date.now();
console.log('Сборка установщика Near Client ' + version + ' (Inno Setup / ISCC)...');
const r = spawnSync(iscc, [iss], { cwd: root, stdio: 'inherit', windowsHide: true });
if (r.error) {
  console.error('Не удалось запустить ISCC: ' + r.error.message);
  process.exit(1);
}
if (r.status !== 0) {
  console.error('ISCC завершился с кодом ' + r.status);
  process.exit(r.status || 1);
}
if (!fs.existsSync(outFile)) {
  console.error('Ожидался файл ' + outFile + ', но его нет');
  process.exit(1);
}
const bytes = fs.statSync(outFile).size;
console.log('Готово: ' + outFile + ' (' + (bytes / 1048576).toFixed(2) + ' МБ) за ' + Math.round((Date.now() - started) / 1000) + ' с');
