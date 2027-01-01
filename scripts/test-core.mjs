// Near Client — самопроверка ядра (запускается без Electron).
// Использование:
//   node scripts/test-core.mjs                  — быстрые проверки (нужен интернет для метаданных)
//   node scripts/test-core.mjs --install        — плюс настоящая установка Minecraft 1.7.10
//   node scripts/test-core.mjs --install=1.12.2 — установка другой версии
//   node scripts/test-core.mjs --keep           — не удалять временную папку
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPaths } from '../src/main/core/paths.js';
import * as util from '../src/main/core/util.js';
import { fetchText, downloadFile } from '../src/main/core/http.js';
import {
  getManifest, listVersions, getVersionJson, listLoaders,
  forgeInstallerUrl, neoForgeInstallerUrl, neoForgePrefix, neoForgeLegacySupported
} from '../src/main/core/meta.js';
import { collectLibraries, getOsInfo, evaluateRules, parseMavenName } from '../src/main/core/libraries.js';
import { inferJavaMajor } from '../src/main/core/installer.js';
import { loadVersionChain, mergeChain, splitArgs } from '../src/main/core/launch.js';
import { Manager } from '../src/main/manager.js';

const argv = process.argv.slice(2);
const installArg = argv.find((a) => a === '--install' || a.startsWith('--install='));
const installVersion = installArg && installArg.includes('=') ? installArg.split('=')[1] : '1.7.10';
const keep = argv.includes('--keep');

let passed = 0;
const failures = [];

function check(cond, label, detail) {
  if (cond) {
    passed++;
    console.log('  ok   ' + label);
  } else {
    failures.push(label + (detail ? ' — ' + detail : ''));
    console.log('  FAIL ' + label + (detail ? ' — ' + detail : ''));
  }
}

function eq(actual, expected, label) {
  check(actual === expected, label, 'получено ' + JSON.stringify(actual) + ', ожидалось ' + JSON.stringify(expected));
}

async function group(title, fn) {
  console.log('\n# ' + title);
  try {
    await fn();
  } catch (e) {
    failures.push(title + ': ' + ((e && e.stack) || e));
    console.log('  FAIL группа упала: ' + ((e && e.stack) || e));
  }
}

const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'near-client-test-'));
const coreDir = path.join(rootDir, 'core');
const ctx = { paths: createPaths(coreDir), settings: {} };
let createdCorePaths = null;

console.log('Near Client — тесты ядра');
console.log('временная папка: ' + rootDir);

// ---------------------------------------------------------------------------
await group('Утилиты', async () => {
  const uuid = util.offlineUuid('Steve');
  check(/^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(uuid), 'офлайн-UUID имеет формат UUID v3: ' + uuid);
  eq(util.offlineUuid('Steve'), uuid, 'офлайн-UUID детерминирован');
  check(util.offlineUuid('Steve') !== util.offlineUuid('Alex'), 'разные ники дают разные UUID');

  eq(util.compareVersionStrings('1.20.4', '1.20.10') < 0, true, '1.20.4 < 1.20.10');
  eq(util.compareVersionStrings('1.21.1', '1.20.6') > 0, true, '1.21.1 > 1.20.6');
  eq(util.compareVersionStrings('26.4.1', '1.21.11') > 0, true, '26.4.1 > 1.21.11');
  eq(util.compareVersionStrings('1.20.1-rc1', '1.20.1') < 0, true, '1.20.1-rc1 < 1.20.1');
  eq(util.compareVersionStrings('1.20.1', '1.20.1'), 0, 'равные версии равны');

  eq(util.majorFromJavaVersion('1.8.0_392'), 8, 'Java 1.8 → 8');
  eq(util.majorFromJavaVersion('17.0.9'), 17, 'Java 17 → 17');
  eq(util.majorFromJavaVersion('25.0.1'), 25, 'Java 25 → 25');
  eq(util.majorFromJavaVersion('21'), 21, 'Java 21 → 21');
  eq(util.majorFromJavaVersion(''), null, 'пустая версия Java → null');
  eq(util.parseJavaVersionOutput('openjdk version "21.0.5" 2024-10-15').major, 21, 'разбор вывода java -version');

  eq(util.sanitizeId('My Cool Instance!!'), 'my-cool-instance', 'sanitizeId');
  eq(util.sanitizeId('!!!'), 'instance', 'sanitizeId fallback');

  const mvn = parseMavenName('org.ow2.asm:asm:9.6');
  eq(mvn.group, 'org.ow2.asm', 'parseMavenName: group');
  eq(mvn.artifact, 'asm', 'parseMavenName: artifact');
  eq(mvn.version, '9.6', 'parseMavenName: version');
  eq(mvn.path, 'org/ow2/asm/asm/9.6/asm-9.6.jar', 'parseMavenName: path');

  // Java major inference for installer selection
  const table = [
    ['26.4.1', 25], ['27.0.0', 25], ['1.21.1', 21], ['1.21', 21], ['1.20.6', 21], ['1.20.5', 21],
    ['1.20.4', 17], ['1.19.4', 17], ['1.18.2', 17], ['1.17.1', 16], ['1.16.5', 8], ['1.12.2', 8], ['1.7.10', 8]
  ];
  for (const [ver, want] of table) eq(inferJavaMajor(ver), want, 'inferJavaMajor(' + ver + ') = ' + want);
});

// ---------------------------------------------------------------------------
await group('HTTP-загрузчик', async () => {
  const dlDir = path.join(rootDir, 'dl');
  fs.mkdirSync(dlDir, { recursive: true });
  const url = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
  const dest = path.join(dlDir, 'manifest.json');
  const r1 = await downloadFile(url, dest, { retries: 1 });
  check(r1.bytes > 100000, 'downloadFile скачал манифест (' + r1.bytes + ' Б)');
  check(fs.statSync(dest).size === r1.bytes, 'размер файла на диске совпадает');
  const r2 = await downloadFile(url, dest, { retries: 1 });
  eq(r2.skipped, true, 'повторная загрузка пропускается (файл уже есть)');
  const text = await fetchText(url);
  const json = JSON.parse(text);
  check(Array.isArray(json.versions) && json.versions.length > 900, 'fetchText вернул манифест (' + json.versions.length + ' версий)');
  let err404 = null;
  try {
    await fetchText('https://piston-meta.mojang.com/mc/game/no-such-file-' + Date.now() + '.json', { retries: 0, timeoutMs: 15000 });
  } catch (e) {
    err404 = e;
  }
  check(!!err404, 'fetchText отклоняет 404');
});

// ---------------------------------------------------------------------------
let v1201 = null;
let v2641 = null;
await group('Метаданные Mojang и загрузчики', async () => {
  const t0 = Date.now();
  const manifest = await getManifest(ctx);
  check(manifest && Array.isArray(manifest.versions) && manifest.versions.length > 900, 'манифест: ' + (manifest.versions || []).length + ' версий');
  check(manifest.latest && /^\d/.test(manifest.latest.release || ''), 'манифест: latest.release = ' + (manifest.latest && manifest.latest.release));
  const lv = await listVersions(ctx);
  const ids = new Set(lv.versions.map((v) => v.id));
  check(ids.has('26.4.1') && ids.has('1.20.1') && ids.has('1.12.2') && ids.has('1.7.10'), 'listVersions содержит 26.4.1, 1.20.1, 1.12.2, 1.7.10');
  check(lv.versions.some((v) => v.type === 'snapshot'), 'listVersions содержит снапшоты');
  check(lv.versions.some((v) => v.type === 'old_beta'), 'listVersions содержит старые бета-версии');
  console.log('  [манифест: ' + Math.round((Date.now() - t0) / 1000) + ' c]');

  v1201 = await getVersionJson(ctx, '1.20.1');
  eq(v1201.javaVersion.majorVersion, 17, '1.20.1 требует Java 17');
  check(/^https:/.test(v1201.downloads.client.url), '1.20.1: URL клиента https');
  check((v1201.libraries || []).length > 30, '1.20.1: библиотек ' + (v1201.libraries || []).length);
  v2641 = await getVersionJson(ctx, '26.4.1');
  eq(v2641.javaVersion.majorVersion, 25, '26.4.1 требует Java 25');
  check((v2641.libraries || []).length > 50, '26.4.1: библиотек ' + (v2641.libraries || []).length);
  check(v2641.assetIndex && v2641.assetIndex.id && v2641.assetIndex.url, '26.4.1: есть индекс ресурсов ' + (v2641.assetIndex && v2641.assetIndex.id));

  let missing = null;
  try {
    await getVersionJson(ctx, 'no-such-version-xyz');
  } catch (e) {
    missing = e.message;
  }
  check(!!missing, 'несуществующая версия отклоняется: ' + missing);

  // Libraries & rules
  const osInfo = getOsInfo();
  if (process.platform === 'win32') eq(osInfo.name, 'windows', 'getOsInfo: windows');
  const win = { name: 'windows', version: '10.0', arch: 'x64' };
  const mac = { name: 'osx', version: '14.0', arch: 'x64' };
  eq(evaluateRules([{ action: 'allow', os: { name: 'windows' } }], {}, win), true, 'правило allow windows');
  eq(evaluateRules([{ action: 'allow', os: { name: 'windows' } }], {}, mac), false, 'правило allow windows не подходит macOS');
  eq(evaluateRules([{ action: 'allow' }, { action: 'disallow', os: { name: 'osx' } }], {}, mac), false, 'правило disallow osx');
  eq(evaluateRules([{ action: 'allow' }, { action: 'disallow', os: { name: 'osx' } }], {}, win), true, 'правило allow+disallow на windows');
  eq(evaluateRules([{ action: 'allow', features: { has_custom_resolution: true } }], {}, win), false, 'правило features без фичи');
  eq(evaluateRules([{ action: 'allow', features: { has_custom_resolution: true } }], { has_custom_resolution: true }, win), true, 'правило features с фичей');

  const libs = collectLibraries(v2641, osInfo, { has_custom_resolution: true });
  check(libs.classpath.length > 40, 'collectLibraries(26.4.1): classpath ' + libs.classpath.length + ' библиотек');
  check(libs.classpath.every((l) => l.path && /^https?:/.test(l.url)), 'collectLibraries: у всех библиотек есть path и URL');
  check(new Set(libs.classpath.map((l) => l.path)).size === libs.classpath.length, 'collectLibraries: нет дублей в classpath');
  check(libs.classpath.some((l) => /org\/lwjgl\/lwjgl\//.test(l.path)), 'collectLibraries: LWJGL присутствует');
  check(libs.classpath.some((l) => /natives-windows/.test(l.path)), 'collectLibraries: нативные LWJGL для Windows есть в classpath');
  const legacyLibs = collectLibraries(v1201, osInfo, {});
  check(legacyLibs.classpath.some((l) => /natives-windows/.test(l.path)) || legacyLibs.natives.length >= 1, 'collectLibraries(1.20.1): нативные библиотеки учтены');

  // Loader URL / naming helpers
  eq(forgeInstallerUrl('1.20.1-47.4.32'), 'https://maven.minecraftforge.net/net/minecraftforge/forge/1.20.1-47.4.32/forge-1.20.1-47.4.32-installer.jar', 'forgeInstallerUrl');
  eq(neoForgeInstallerUrl('26.4.1.5-beta', false), 'https://maven.neoforged.net/releases/net/neoforged/neoforge/26.4.1.5-beta/neoforge-26.4.1.5-beta-installer.jar', 'neoForgeInstallerUrl (modern)');
  eq(neoForgeInstallerUrl('1.20.1-47.1.106', true), 'https://maven.neoforged.net/releases/net/neoforged/forge/1.20.1-47.1.106/forge-1.20.1-47.1.106-installer.jar', 'neoForgeInstallerUrl (legacy)');
  eq(neoForgePrefix('26.4.1'), '26.4.1.', 'neoForgePrefix(26.4.1)');
  eq(neoForgePrefix('1.20.1'), '20.1.', 'neoForgePrefix(1.20.1)');
  eq(neoForgeLegacySupported('1.20.1'), true, 'NeoForge legacy для 1.20.1');
  eq(neoForgeLegacySupported('1.20.2'), false, 'NeoForge legacy не для 1.20.2');

  // Live loader lists (Forge/NeoForge Maven metadata can be slow the first time)
  const tL = Date.now();
  const l1201 = await listLoaders(ctx, '1.20.1');
  console.log('  [загрузчики 1.20.1: ' + Math.round((Date.now() - tL) / 1000) + ' c]');
  check(l1201.fabric.length > 50 && l1201.fabric.some((x) => x.recommended), '1.20.1: Fabric ' + l1201.fabric.length + ' версий, есть рекомендуемая');
  check(l1201.forge.length > 20 && l1201.forge.some((x) => x.recommended), '1.20.1: Forge ' + l1201.forge.length + ' версий, есть рекомендуемая');
  check(l1201.neoforge.length > 5, '1.20.1: NeoForge ' + l1201.neoforge.length + ' версий');
  check(l1201.quilt.length > 100 && l1201.quilt.some((x) => x.recommended), '1.20.1: Quilt ' + l1201.quilt.length + ' версий, есть рекомендуемая');
  check(l1201.quilt.some((x) => x.id === '0.27.1'), '1.20.1: Quilt содержит версию 0.27.1');
  const l1122 = await listLoaders(ctx, '1.12.2');
  eq(l1122.quilt.length, 0, '1.12.2: Quilt не поддерживается (нужен Intermediary)');
  check(l1201.forge.every((x) => x.id.startsWith('1.20.1-')), '1.20.1: id Forge начинаются с 1.20.1-');

  const l2641 = await listLoaders(ctx, '26.4.1');
  check(l2641.fabric.length > 50 && l2641.fabric.some((x) => x.recommended), '26.4.1: Fabric ' + l2641.fabric.length + ' версий, есть рекомендуемая');
  check(l2641.forge.length >= 1 && l2641.forge[0].id.startsWith('26.4.1-'), '26.4.1: Forge ' + l2641.forge.length + ' версий');
  check(l2641.neoforge.length >= 1, '26.4.1: NeoForge ' + l2641.neoforge.length + ' версий');
  const tC = Date.now();
  await listLoaders(ctx, '1.20.1');
  check(Date.now() - tC < 400, 'повторный запрос списка загрузчиков берётся из кэша (' + (Date.now() - tC) + ' мс)');
});

// ---------------------------------------------------------------------------
await group('Наследование версий (mergeChain)', async () => {
  const writeVer = (id, data) => {
    const dir = path.join(coreDir, 'versions', id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(data));
  };
  writeVer('base-1.0', {
    id: 'base-1.0',
    mainClass: 'BaseMain',
    arguments: { game: ['--base'], jvm: ['-Xbase'] },
    libraries: [{ name: 'com.example:base:1.0', downloads: { artifact: { path: 'com/example/base/1.0/base-1.0.jar', url: 'https://example.invalid/base.jar' } } }],
    assetIndex: { id: 'x', url: 'https://example.invalid/a.json' },
    downloads: { client: { url: 'https://example.invalid/c.jar', size: 1 } },
    javaVersion: { majorVersion: 17 }
  });
  writeVer('child-1.0', {
    id: 'child-1.0',
    inheritsFrom: 'base-1.0',
    mainClass: 'ChildMain',
    arguments: { game: ['--child'], jvm: ['-Xchild'] },
    libraries: [{ name: 'com.example:child:1.0', downloads: { artifact: { path: 'com/example/child/1.0/child-1.0.jar', url: 'https://example.invalid/child.jar' } } }]
  });
  const chain = await loadVersionChain(ctx, 'child-1.0');
  eq(chain.length, 2, 'цепочка из 2 версий');
  eq(chain[0].id, 'base-1.0', 'родитель первый в цепочке');
  const merged = mergeChain(chain, 'child-1.0');
  eq(merged.mainClass, 'ChildMain', 'mainClass дочерней версии');
  eq(merged.arguments.game.join(','), '--base,--child', 'game-аргументы объединены');
  eq(merged.arguments.jvm.join(','), '-Xbase,-Xchild', 'jvm-аргументы объединены');
  eq(merged.libraries.length, 2, 'библиотеки объединены');
  eq(merged.jar, 'child-1.0', 'jar по умолчанию = id корневой версии');
  eq(merged.javaVersion.majorVersion, 17, 'javaVersion унаследована от родителя');
  eq(merged.assetIndex.id, 'x', 'assetIndex унаследован');
  eq(splitArgs('-Xmx2G "-Dfoo=bar baz" --x').join('|'), '-Xmx2G|-Dfoo=bar baz|--x', 'splitArgs разбирает кавычки');
});

// ---------------------------------------------------------------------------
await group('Manager: аккаунты, настройки, сборки', async () => {
  const mgrDir = path.join(rootDir, 'mgr');
  const events = [];
  const m = new Manager({ dataDir: mgrDir, appVersion: '1.0.0', platform: 'win32', emit: (e) => events.push(e) });
  await m.init();
  const st = m.getState();
  check(st.ready === true, 'state.ready');
  eq(st.instances.length, 0, 'новый профиль без сборок');
  eq(st.accounts.length, 0, 'новый профиль без аккаунтов');
  check(st.settings && st.settings.ramMb >= 256, 'настройки по умолчанию: RAM ' + st.settings.ramMb);
  check(path.isAbsolute(m.paths.runtime), 'пути данных абсолютные (важно для запуска Java)');

  const acc = m.addAccount('Steve');
  eq(acc.type, 'offline', 'аккаунт офлайн');
  eq(acc.name, 'Steve', 'имя аккаунта');
  check(/^[0-9a-f-]{36}$/.test(acc.uuid), 'UUID аккаунта');
  let err = null;
  try { m.addAccount('ab'); } catch (e) { err = e.message; }
  check(!!err, 'слишком короткий ник отклоняется');
  err = null;
  try { m.addAccount('steve'); } catch (e) { err = e.message; }
  check(!!err && /уже существует/.test(err), 'дубликат ника отклоняется');
  m.addAccount('Alex');
  eq(m.listAccounts().length, 2, 'два аккаунта');
  eq(m.getState().selectedAccountId, acc.id, 'первый аккаунт выбран автоматически');
  m.selectAccount(m.listAccounts()[1].id);
  eq(m.getState().selectedAccountId, m.listAccounts()[1].id, 'переключение аккаунта');
  err = null;
  try { m.selectAccount('nope'); } catch (e) { err = e.message; }
  check(/не найден/.test(err || ''), 'выбор несуществующего аккаунта отклоняется');

  const s2 = m.updateSettings({ ramMb: 3072, jvmArgs: '-XX:+UseG1GC', fullscreen: true });
  eq(s2.ramMb, 3072, 'настройка RAM');
  eq(s2.jvmArgs, '-XX:+UseG1GC', 'настройка JVM-аргументов');
  eq(s2.fullscreen, true, 'настройка fullscreen');
  eq(m.updateSettings({ ramMb: 1 }).ramMb, 256, 'RAM ограничена снизу 256 МБ');
  eq(m.updateSettings({ windowWidth: 99999 }).windowWidth, 7680, 'ширина окна ограничена');

  err = null;
  try { m.createInstance({ mcVersion: '' }); } catch (e) { err = e.message; }
  check(/версия/i.test(err || ''), 'сборка без версии отклоняется');
  err = null;
  try { m.createInstance({ mcVersion: '1.20.1', loader: 'fabric' }); } catch (e) { err = e.message; }
  check(/загрузчик/i.test(err || ''), 'Fabric без версии загрузчика отклоняется');
  err = null;
  try { m.updateInstance('nope', { name: 'x' }); } catch (e) { err = e.message; }
  check(/не найдена/.test(err || ''), 'переименование несуществующей сборки отклоняется');
  eq(await m.removeInstance('nope'), false, 'удаление несуществующей сборки → false');
  eq((await m.launch('nope')).ok, false, 'запуск несуществующей сборки запрещён');
  eq((await m.launch('nope')).error, 'Сборка не найдена', 'текст ошибки запуска');
  eq(m.getLogs('nope').length, 0, 'логи несуществующей сборки пусты');
  eq(m.listTasks().length, 0, 'активных задач нет');
  check(events.some((e) => e.type === 'state'), 'Manager шлёт события state');
  m.dispose();

  const m2 = new Manager({ dataDir: mgrDir, appVersion: '1.0.0', platform: 'win32', emit: () => {} });
  await m2.init();
  eq(m2.listAccounts().length, 2, 'аккаунты сохраняются на диск');
  eq(m2.getSettings().ramMb, 256, 'настройки сохраняются на диск');
  eq(m2.listInstances().length, 0, 'сборки сохраняются на диск');
  check(fs.existsSync(path.join(mgrDir, 'accounts.json')), 'accounts.json создан');
  m2.dispose();
});

// ---------------------------------------------------------------------------
if (installArg) {
  await group('Настоящая установка Minecraft ' + installVersion + ' (vanilla)', async () => {
    const dir = path.join(rootDir, 'install');
    const m = new Manager({ dataDir: dir, appVersion: '1.0.0', platform: process.platform, emit: () => {} });
    await m.init();
    const acc = m.addAccount('Tester');
    m.selectAccount(acc.id);
    const inst = m.createInstance({ mcVersion: installVersion, loader: 'vanilla', name: 'Автотест ' + installVersion });
    console.log('  [установка ' + inst.id + '…]');
    const t0 = Date.now();
    let finalTask = null;
    let lastPrint = 0;
    while (Date.now() - t0 < 15 * 60 * 1000) {
      const tasks = m.listTasks();
      const t = tasks.find((x) => x.id === inst.id || x.kind === 'install');
      if (t) {
        finalTask = t;
        if (Date.now() - lastPrint > 15000) {
          lastPrint = Date.now();
          console.log('  [' + Math.round((Date.now() - t0) / 1000) + ' c] ' + t.status + ' | ' + (t.stage || '') + ' | ' + (t.progress ? t.progress.current + '%' : ''));
        }
        if (t.status !== 'running') break;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    console.log('  [установка завершена за ' + Math.round((Date.now() - t0) / 1000) + ' c]');
    check(!!finalTask && finalTask.status === 'done', 'задача установки завершена успешно (' + (finalTask && finalTask.status) + (finalTask && finalTask.error ? ': ' + finalTask.error : '') + ')');
    const list = m.listInstances();
    const got = list.find((i) => i.id === inst.id);
    check(!!got && got.installed === true, 'сборка помечена установленной');
    check(!!got && got.installing === false, 'флаг installing сброшен');
    const vdir = path.join(dir, 'versions', installVersion);
    check(fs.existsSync(path.join(vdir, installVersion + '.json')), 'JSON версии на диске');
    check(fs.existsSync(path.join(vdir, installVersion + '.jar')), 'клиентский jar на диске');
    check(fs.existsSync(path.join(dir, 'libraries')) && fs.readdirSync(path.join(dir, 'libraries')).length > 0, 'библиотеки распакованы');
    const assetsIdx = path.join(dir, 'assets', 'indexes');
    check(fs.existsSync(assetsIdx) && fs.readdirSync(assetsIdx).length > 0, 'индекс ресурсов скачан');
    const objDir = path.join(dir, 'assets', 'objects');
    let objCount = 0;
    if (fs.existsSync(objDir)) {
      for (const a of fs.readdirSync(objDir)) objCount += fs.readdirSync(path.join(objDir, a)).length;
    }
    check(objCount > 10, 'объекты ресурсов скачаны (' + objCount + ')');
    const logs = m.getLogs(inst.id);
    check(Array.isArray(logs), 'логи сборки доступны');
    m.dispose();
  });
} else {
  console.log('\n# Настоящая установка пропущена (запустите с --install, чтобы проверить загрузку игры)');
}

// ---------------------------------------------------------------------------
// Каталог готовых сборок, моды Modrinth/CurseForge и установка модов через Manager.
await (await import('./test-catalog.mjs')).runCatalogTests({ group, check, eq, rootDir });

// ---------------------------------------------------------------------------
if (!keep) {
  try { fs.rmSync(rootDir, { recursive: true, force: true }); } catch {}
} else {
  console.log('\nВременная папка сохранена: ' + rootDir);
}

console.log('\n========================================');
console.log('Пройдено проверок: ' + passed + ', провалено: ' + failures.length);
if (failures.length) {
  console.log('Провалы:');
  for (const f of failures) console.log(' - ' + f);
  process.exit(1);
}
console.log('Все проверки пройдены.');
