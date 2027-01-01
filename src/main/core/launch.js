import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import AdmZip from 'adm-zip';
import { downloadMany } from './http.js';
import { ensureDir, fileExists, readJsonSync, fileSize, offlineUuid, clamp } from './util.js';
import { collectLibraries, getOsInfo, evaluateRules } from './libraries.js';
import { getVersionJson } from './meta.js';
import { ensureJava, scanModsJavaRequirement } from './java.js';
import { prepareAssets, killTree, inferJavaMajor } from './installer.js';

export const APP_VERSION = '1.0.0';
export const LAUNCHER_NAME = 'NearClient';

export async function loadVersionChain(ctx, versionId) {
  const chain = [];
  const seen = new Set();
  let id = versionId;
  while (id) {
    if (seen.has(id)) throw new Error('Циклическая зависимость версий: ' + id);
    seen.add(id);
    const json = await getVersionJson(ctx, id);
    chain.unshift(json);
    id = json.inheritsFrom || null;
    if (chain.length > 16) throw new Error('Слишком длинная цепочка наследования версий');
  }
  return chain;
}

export function mergeChain(chain, rootId) {
  const root = chain[0];
  const merged = JSON.parse(JSON.stringify(root));
  for (let i = 1; i < chain.length; i++) {
    const child = chain[i];
    if (child.arguments || merged.arguments) {
      const pa = merged.arguments || {};
      const ca = child.arguments || {};
      merged.arguments = {
        game: (pa.game || []).concat(ca.game || []),
        jvm: (pa.jvm || []).concat(ca.jvm || [])
      };
    }
    if (child.minecraftArguments) merged.minecraftArguments = child.minecraftArguments;
    const keys = ['id', 'mainClass', 'assets', 'assetIndex', 'downloads', 'javaVersion', 'logging', 'type', 'releaseTime', 'time', 'jar', 'complianceLevel', 'minimumLauncherVersion'];
    for (const k of keys) {
      if (child[k] !== undefined) merged[k] = child[k];
    }
    merged.libraries = (merged.libraries || []).concat(child.libraries || []);
  }
  merged.jar = merged.jar || rootId;
  return merged;
}

export function splitArgs(str) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(String(str || '')))) {
    if (m[1] !== undefined) out.push(m[1]);
    else if (m[2] !== undefined) out.push(m[2]);
    else out.push(m[3]);
  }
  return out;
}

function evalArgs(entries, features, osInfo) {
  const out = [];
  if (!Array.isArray(entries)) return out;
  for (const item of entries) {
    if (typeof item === 'string') {
      out.push(item);
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    if (item.rules && !evaluateRules(item.rules, features, osInfo)) continue;
    const v = item.value;
    if (Array.isArray(v)) {
      for (const x of v) if (typeof x === 'string') out.push(x);
    } else if (typeof v === 'string') {
      out.push(v);
    }
  }
  return out;
}

function extractNatives(jarPath, targetDir, exclude) {
  const zip = new AdmZip(jarPath);
  const entries = zip.getEntries();
  const base = path.resolve(targetDir);
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const name = String(entry.entryName).replace(/\\/g, '/');
    if (!name || name.startsWith('META-INF/')) continue;
    let skip = false;
    for (const ex of exclude || []) {
      const pat = String(ex).replace(/\\/g, '/');
      if (pat && name.startsWith(pat)) {
        skip = true;
        break;
      }
    }
    if (skip) continue;
    const dest = path.resolve(targetDir, name);
    if (!dest.startsWith(base + path.sep)) continue;
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, entry.getData());
  }
}

function applyGameOptions(gameDir, settings) {
  try {
    const file = path.join(gameDir, 'options.txt');
    let lines = [];
    if (fileExists(file)) {
      try {
        lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
        if (lines.length && lines[lines.length - 1] === '') lines.pop();
      } catch {
        lines = [];
      }
    }
    const want = settings.fullscreen ? 'true' : 'false';
    let found = false;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].indexOf('fullscreen:') === 0) {
        lines[i] = 'fullscreen:' + want;
        found = true;
      }
    }
    if (!found) lines.push('fullscreen:' + want);
    fs.writeFileSync(file, lines.join('\n') + '\n', 'utf8');
  } catch {}
}

function substitute(arg, placeholders) {
  return String(arg).replace(/\$(?:\{([a-zA-Z0-9_]+)\})/g, (m, key) => {
    if (Object.prototype.hasOwnProperty.call(placeholders, key)) return placeholders[key];
    return m;
  });
}

// Forge/NeoForge передают в ignoreList имя клиентского jar через ${version_name}.jar.
// У нас версия называется иначе (neoforge-21.1.268), а клиентский jar лежит как 1.21.1.jar,
// поэтому без явного добавления его имени ModLauncher поднимает второй модуль _1._21._1
// и падает с ResolutionException (дублирующиеся пакеты с модулем minecraft).
export function ensureIgnoreListHasJar(arg, clientJarPath) {
  const s = String(arg == null ? '' : arg);
  if (!/^-DignoreList=/i.test(s)) return s;
  const base = path.basename(String(clientJarPath || ''));
  if (!base) return s;
  const eq = s.indexOf('=');
  const names = s.slice(eq + 1).split(',').map((x) => x.trim()).filter(Boolean);
  const lower = new Set(names.map((x) => x.toLowerCase()));
  if (!lower.has(base.toLowerCase())) names.push(base);
  return s.slice(0, eq + 1) + names.join(',');
}

export async function buildLaunchPlan(ctx, instance, account, opts = {}) {
  const reporter = opts.reporter || null;
  const signal = opts.signal || null;
  const appVersion = opts.appVersion || APP_VERSION;
  const settings = ctx.settings;
  const phase = (label, a, b) => {
    if (reporter) reporter.phase(label, a, b);
  };
  const set = (frac) => {
    if (reporter) reporter.set(frac);
  };

  phase('Чтение профиля версии', 0, 3);
  const chain = await loadVersionChain(ctx, instance.versionId);
  const rootId = chain[0].id;
  const merged = mergeChain(chain, rootId);
  set(1);

  const osInfo = getOsInfo();
  const features = {
    has_custom_resolution: Number(settings.windowWidth) > 0 && Number(settings.windowHeight) > 0,
    is_demo_user: false
  };
  const gameJavaMajor = (merged.javaVersion && merged.javaVersion.majorVersion) || inferJavaMajor(rootId);
  const gameDir = ctx.paths.instanceDir(instance.id);
  const modsJava = scanModsJavaRequirement(path.join(gameDir, 'mods'));
  const javaMajor = Math.max(gameJavaMajor, modsJava.javaMajor || 0);

  phase('Поиск Java ' + javaMajor + (modsJava.javaMajor > gameJavaMajor ? ' (требуют моды)' : ''), 3, 10);
  const java = await ensureJava(ctx, javaMajor, reporter, signal, [3, 10], {
    gameMajor: gameJavaMajor,
    modsMajor: modsJava.javaMajor || 0,
    modFiles: modsJava.files
  });
  set(1);

  const libs = collectLibraries(merged, osInfo, features);
  phase('Проверка библиотек', 10, 40);
  const all = libs.classpath.concat(libs.natives);
  const seen = new Set();
  const toDownload = [];
  const missing = [];
  for (const art of all) {
    const dest = path.join(ctx.paths.libraries, art.path);
    const key = dest.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    let ok = false;
    if (fileExists(dest)) {
      if (art.size != null) ok = fileSize(dest) === art.size;
      else if (art.sha1) ok = true;
      else ok = true;
    }
    if (ok) continue;
    if (!art.url) missing.push(art);
    else toDownload.push({ url: art.url, dest, sha1: art.sha1, size: art.size });
  }
  if (toDownload.length) {
    await downloadMany(toDownload, {
      concurrency: 10,
      signal,
      onProgress: (p) => {
        if (reporter) reporter.set(p.frac, p.bytes, p.totalBytes);
      }
    });
  }
  if (missing.length) {
    const names = missing.slice(0, 3).map((a) => path.basename(a.path)).join(', ');
    throw new Error('Не найдены файлы (установите версию заново): ' + names);
  }
  set(1);

  ensureDir(gameDir);
  const nativesDir = ctx.paths.nativesDir(instance.id);
  phase('Подготовка нативных библиотек', 40, 50);
  try {
    fs.rmSync(nativesDir, { recursive: true, force: true });
  } catch {}
  ensureDir(nativesDir);
  for (const nat of libs.natives) {
    const jarPath = path.join(ctx.paths.libraries, nat.path);
    if (!fileExists(jarPath)) continue;
    extractNatives(jarPath, nativesDir, nat.extractExclude);
  }
  set(1);

  phase('Подготовка ресурсов', 50, 60);
  let assetsIndexId = (merged.assetIndex && merged.assetIndex.id) || merged.assets || rootId;
  let index = readJsonSync(path.join(ctx.paths.assetIndexes, assetsIndexId + '.json'), null);
  let virtualDir = null;
  if (index && (index.virtual || index.map_to_resources)) {
    const prepared = await prepareAssets(ctx, merged.assetIndex || { id: assetsIndexId, url: null }, { signal, gameDir });
    if (prepared && prepared.index) index = prepared.index;
    if (prepared && prepared.virtualDir) virtualDir = prepared.virtualDir;
    if (!virtualDir) virtualDir = path.join(ctx.paths.assetVirtual, assetsIndexId);
  } else if (!index && merged.assetIndex && merged.assetIndex.url) {
    const prepared = await prepareAssets(ctx, merged.assetIndex, { signal, gameDir });
    if (prepared && prepared.index) index = prepared.index;
    if (prepared && prepared.virtualDir) virtualDir = prepared.virtualDir;
  }
  const gameAssets = virtualDir || ctx.paths.assets;
  set(1);

  phase('Сборка аргументов запуска', 60, 68);
  const classpath = libs.classpath.map((a) => path.join(ctx.paths.libraries, a.path));
  const clientJar = ctx.paths.versionJar(merged.jar || rootId);
  if (!fileExists(clientJar)) {
    throw new Error('Не найден клиентский jar ' + path.basename(clientJar) + '. Установите версию заново.');
  }
  classpath.push(clientJar);

  const accountName = (account && account.name) || 'Player';
  const uuid = (account && account.uuid) || offlineUuid(accountName);
  const uuidHex = uuid.replace(/-/g, '');
  const placeholders = {
    auth_player_name: accountName,
    auth_uuid: uuidHex,
    auth_access_token: '0',
    auth_session: 'token:0:' + uuidHex,
    auth_xuid: '0',
    clientid: '0',
    user_type: 'legacy',
    user_properties: '{}',
    version_name: merged.id || instance.versionId || rootId,
    version_type: merged.type || 'release',
    game_directory: gameDir,
    assets_root: ctx.paths.assets,
    game_assets: gameAssets,
    assets_index_name: assetsIndexId,
    natives_directory: nativesDir,
    launcher_name: LAUNCHER_NAME,
    launcher_version: appVersion,
    classpath: classpath.join(path.delimiter),
    classpath_separator: path.delimiter,
    library_directory: ctx.paths.libraries,
    resolution_width: String(Number(settings.windowWidth) || 1280),
    resolution_height: String(Number(settings.windowHeight) || 720)
  };

  const rawJvm = merged.arguments && Array.isArray(merged.arguments.jvm) ? merged.arguments.jvm : [];
  const rawGame = merged.arguments && Array.isArray(merged.arguments.game) ? merged.arguments.game : [];
  let jvmArgs = evalArgs(rawJvm, features, osInfo);
  let gameArgs = evalArgs(rawGame, features, osInfo);
  if (!gameArgs.length && merged.minecraftArguments) gameArgs = splitArgs(merged.minecraftArguments);
  const hasClasspathArg = jvmArgs.some((a) => a === '-cp' || a === '-classpath');
  if (!hasClasspathArg) {
    jvmArgs = ['-Djava.library.path=' + nativesDir, '-Dminecraft.launcher.brand=' + LAUNCHER_NAME, '-Dminecraft.launcher.version=' + appVersion, '-cp', placeholders.classpath].concat(jvmArgs);
  }

  let logConfigArg = null;
  let logConfigPath = null;
  if (merged.logging && merged.logging.client && merged.logging.client.argument) {
    const fileId = merged.logging.client.file && merged.logging.client.file.id;
    if (fileId) {
      const candidate = path.join(ctx.paths.logConfigs, fileId);
      if (fileExists(candidate)) {
        logConfigPath = candidate;
        logConfigArg = String(merged.logging.client.argument).split('$' + '{path}').join(candidate);
      }
    }
  }

  const ramMb = clamp(Math.round(Number(settings.ramMb) || 4096), 256, 65536);
  const userJvm = splitArgs(settings.jvmArgs || '');
  const mainClass = merged.mainClass || 'net.minecraft.client.main.Main';

  const args = [];
  args.push('-Xmx' + ramMb + 'M');
  for (const a of jvmArgs) args.push(ensureIgnoreListHasJar(substitute(a, placeholders), clientJar));
  if (logConfigArg) args.push(logConfigArg);
  for (const a of userJvm) args.push(a);
  args.push(mainClass);
  for (const a of gameArgs) args.push(substitute(a, placeholders));
  set(1);

  applyGameOptions(gameDir, settings);

  return {
    versionId: instance.versionId || rootId,
    rootId,
    mainClass,
    javaPath: java.path,
    javaMajor,
    gameJavaMajor,
    modsJavaMajor: modsJava.javaMajor || 0,
    javaVersion: java.version,
    ramMb,
    args,
    jvmArgs: jvmArgs.map((a) => ensureIgnoreListHasJar(substitute(a, placeholders), clientJar)),
    gameArgs: gameArgs.map((a) => substitute(a, placeholders)),
    classpath,
    gameDir,
    nativesDir,
    assetsDir: ctx.paths.assets,
    gameAssets,
    assetsIndexId,
    logConfigPath,
    placeholders
  };
}

export async function launchInstance(ctx, instance, account, opts = {}) {
  const plan = await buildLaunchPlan(ctx, instance, account, opts);
  const signal = opts.signal || null;
  const onLog = typeof opts.onLog === 'function' ? opts.onLog : () => {};

  let child;
  try {
    child = spawn(plan.javaPath, plan.args, {
      cwd: plan.gameDir,
      env: Object.assign({}, process.env, opts.env || {}),
      windowsHide: false,
      stdio: ['ignore', 'pipe', 'pipe']
    });
  } catch (e) {
    throw new Error('Не удалось запустить Java: ' + e.message);
  }

  try {
    await new Promise((resolve, reject) => {
      const onSpawn = () => { cleanup(); resolve(); };
      const onErr = (err) => { cleanup(); reject(new Error('Не удалось запустить Java: ' + err.message)); };
      const cleanup = () => {
        child.removeListener('spawn', onSpawn);
        child.removeListener('error', onErr);
      };
      child.once('spawn', onSpawn);
      child.once('error', onErr);
    });
  } catch (e) {
    throw e;
  }

  let spawnError = null;
  let finished = false;
  let lineBufOut = '';
  let lineBufErr = '';
  const emitLines = (text, isErr) => {
    let buf = isErr ? lineBufErr + text : lineBufOut + text;
    const parts = buf.split(/\r?\n/);
    const rest = parts.pop() || '';
    if (isErr) lineBufErr = rest;
    else lineBufOut = rest;
    for (const line of parts) {
      if (line.length) onLog(line, isErr);
      else onLog('', isErr);
    }
  };
  if (child.stdout) child.stdout.on('data', (chunk) => emitLines(chunk.toString('utf8'), false));
  if (child.stderr) child.stderr.on('data', (chunk) => emitLines(chunk.toString('utf8'), true));

  const done = new Promise((resolve) => {
    const onAbort = () => {
      killTree(child);
    };
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    child.on('error', (err) => {
      spawnError = err;
      if (finished) return;
      finished = true;
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve({ code: -1, signal: null, error: err.message });
    });
    child.on('close', (code, sig) => {
      if (finished) return;
      finished = true;
      if (signal) signal.removeEventListener('abort', onAbort);
      if (lineBufOut) onLog(lineBufOut, false);
      if (lineBufErr) onLog(lineBufErr, true);
      lineBufOut = '';
      lineBufErr = '';
      resolve({ code: code == null ? -1 : code, signal: sig || null, error: spawnError ? spawnError.message : null });
    });
  });

  return { child, plan, done };
}

export { extractNatives };
