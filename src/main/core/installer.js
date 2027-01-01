import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fetchText, downloadFile, downloadMany } from './http.js';
import { ensureDir, fileExists, readJsonSync, writeJsonSync, fileSize, abortError } from './util.js';
import { collectLibraries, getOsInfo } from './libraries.js';
import { getVersionJson, saveVersionJson, getLoaderProfile, forgeInstallerUrl, neoForgeInstallerUrl, neoForgeLegacySupported } from './meta.js';
import { ensureJava } from './java.js';

export function killTree(child) {
  if (!child || !child.pid) return;
  if (process.platform === 'win32') {
    try {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } catch {}
  } else {
    try { child.kill('SIGKILL'); } catch {}
  }
}

function makeSection(reporter, from, to) {
  if (!reporter) return { phase() {}, set() {} };
  const a = from;
  const b = to;
  return {
    phase(label) { reporter.phase(label, a, b); },
    set(frac, bytes, total) { reporter.set(frac, bytes, total); }
  };
}

function clamp01(x) {
  return Math.max(0, Math.min(1, Number(x) || 0));
}

async function downloadOneWithProgress(entry, dest, section, signal) {
  let bytes = 0;
  let total = entry.size || 0;
  let last = 0;
  await downloadFile(entry.url, dest, {
    size: entry.size,
    sha1: entry.sha1,
    signal,
    onBytes: (delta, t) => {
      bytes += delta;
      if (t) total = t;
      const now = Date.now();
      if (now - last >= 100) {
        last = now;
        section.set(total > 0 ? clamp01(bytes / total) : 0, bytes, total);
      }
    }
  });
  section.set(1, total || bytes, total || bytes);
}

async function fetchAssetIndex(ctx, assetIndex, signal) {
  const dest = path.join(ctx.paths.assetIndexes, assetIndex.id + '.json');
  const local = readJsonSync(dest, null);
  if (local && local.objects) return local;
  const text = await fetchText(assetIndex.url, { signal, timeoutMs: 60000 });
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Некорректный индекс ресурсов ' + assetIndex.id);
  }
  ensureDir(ctx.paths.assetIndexes);
  writeJsonSync(dest, data);
  return data;
}

function copyVirtualFiles(ctx, objects, targetDir) {
  ensureDir(targetDir);
  let copied = 0;
  for (const name of Object.keys(objects)) {
    const o = objects[name];
    if (!o || !o.hash) continue;
    const src = path.join(ctx.paths.assetObjects, o.hash.slice(0, 2), o.hash);
    if (!fileExists(src)) continue;
    const dst = path.join(targetDir, name.split('/').join(path.sep));
    try {
      if (!fileExists(dst) || fileSize(dst) !== o.size) {
        ensureDir(path.dirname(dst));
        fs.copyFileSync(src, dst);
        copied++;
      }
    } catch {}
  }
  return copied;
}

export async function prepareAssets(ctx, assetIndex, opts) {
  if (!assetIndex || !assetIndex.url) return { index: null, virtualDir: null };
  const index = await fetchAssetIndex(ctx, assetIndex, opts && opts.signal);
  let virtualDir = null;
  if (index.virtual || index.map_to_resources) {
    virtualDir = path.join(ctx.paths.assetVirtual, assetIndex.id);
    copyVirtualFiles(ctx, index.objects || {}, virtualDir);
    if (index.map_to_resources && opts && opts.gameDir) {
      copyVirtualFiles(ctx, index.objects || {}, path.join(opts.gameDir, 'resources'));
    }
  }
  return { index, virtualDir };
}

export async function installVanilla(ctx, mcVersion, reporter, signal, range, opts) {
  const R = range || [0, 100];
  const span = R[1] - R[0];
  // Section bounds are percentages (0..100) of the [R[0], R[1]] range.
  const sec = (a, b) => makeSection(reporter, R[0] + (span * a) / 100, R[0] + (span * b) / 100);
  let s = sec(0, 2);
  s.phase('Получение данных версии ' + mcVersion);
  const ver = await getVersionJson(ctx, mcVersion);
  s.set(1);

  const osInfo = getOsInfo();
  const libs = collectLibraries(ver, osInfo, {});
  const dl = ver.downloads || {};
  if (!dl.client || !dl.client.url) {
    throw new Error('Для версии ' + mcVersion + ' недоступен клиент Minecraft');
  }

  s = sec(2, 32);
  s.phase('Скачивание клиента Minecraft');
  await downloadOneWithProgress(dl.client, ctx.paths.versionJar(ver.id), s, signal);

  s = sec(32, 68);
  s.phase('Скачивание библиотек');
  const seenDest = new Set();
  const items = [];
  for (const art of libs.classpath.concat(libs.natives)) {
    if (!art.url) continue;
    const dest = path.join(ctx.paths.libraries, art.path);
    const key = dest.toLowerCase();
    if (seenDest.has(key)) continue;
    seenDest.add(key);
    items.push({ url: art.url, dest, sha1: art.sha1, size: art.size });
  }
  const logFile = ver.logging && ver.logging.client && ver.logging.client.file;
  if (logFile && logFile.url) {
    items.push({
      url: logFile.url,
      dest: path.join(ctx.paths.logConfigs, logFile.id || path.basename(new URL(logFile.url).pathname)),
      sha1: logFile.sha1 || null,
      size: logFile.size == null ? null : logFile.size
    });
  }
  await downloadMany(items, {
    concurrency: 10,
    signal,
    onProgress: (p) => s.set(p.frac, p.bytes, p.totalBytes)
  });
  s.set(1);

  s = sec(68, 97);
  const ai = ver.assetIndex;
  if (ai && ai.url) {
    s.phase('Получение списка ресурсов');
    const index = await fetchAssetIndex(ctx, ai, signal);
    const objects = index.objects || {};
    const assetsItems = [];
    const seen = new Set();
    for (const name of Object.keys(objects)) {
      const o = objects[name];
      if (!o || !o.hash || seen.has(o.hash)) continue;
      seen.add(o.hash);
      assetsItems.push({
        url: 'https://resources.download.minecraft.net/' + o.hash.slice(0, 2) + '/' + o.hash,
        dest: path.join(ctx.paths.assetObjects, o.hash.slice(0, 2), o.hash),
        sha1: o.hash,
        size: o.size == null ? null : o.size
      });
    }
    s.phase('Скачивание ресурсов');
    await downloadMany(assetsItems, {
      concurrency: 16,
      signal,
      onProgress: (p) => s.set(p.frac, p.bytes, p.totalBytes)
    });
    s.set(1);
    if (index.virtual || index.map_to_resources) {
      s.phase('Подготовка ресурсов');
      const virtualDir = path.join(ctx.paths.assetVirtual, ai.id);
      copyVirtualFiles(ctx, objects, virtualDir);
      const gameDir = opts && opts.gameDir;
      if (index.map_to_resources && gameDir) {
        copyVirtualFiles(ctx, objects, path.join(gameDir, 'resources'));
      }
      s.set(1);
    }
  } else {
    s.phase('Ресурсы не требуются');
    s.set(1);
  }

  s = sec(97, 100);
  s.phase('Проверка установки');
  s.set(1);
  return { versionId: ver.id };
}

function listVersionIds(ctx) {
  try {
    return fs.readdirSync(ctx.paths.versions, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
  } catch {
    return [];
  }
}

function detectNewVersion(ctx, beforeIds, mcVersion, startMs) {
  const after = listVersionIds(ctx);
  const fresh = after.filter((id) => !beforeIds.has(id));
  const freshJsons = [];
  for (const id of fresh) {
    const json = readJsonSync(ctx.paths.versionJson(id), null);
    if (json && json.id) freshJsons.push({ id, json, mtime: 0 });
  }
  let pick = freshJsons.find((c) => c.json.inheritsFrom === mcVersion) || freshJsons[0] || null;
  if (!pick) {
    let best = null;
    for (const id of after) {
      const jf = ctx.paths.versionJson(id);
      try {
        const st = fs.statSync(jf);
        if (st.mtimeMs >= startMs - 3000) {
          const json = readJsonSync(jf, null);
          if (json && json.inheritsFrom === mcVersion && (!best || st.mtimeMs > best.mtime)) {
            best = { id, json, mtime: st.mtimeMs };
          }
        }
      } catch {}
    }
    pick = best;
  }
  return pick ? pick.id : null;
}

function fallbackVersionIds(mc, loader, loaderVersion) {
  const label = loaderVersion.indexOf(mc + '-') === 0 ? loaderVersion.slice(mc.length + 1) : loaderVersion;
  if (loader === 'forge') return [mc + '-forge-' + label, 'forge-' + label];
  if (loader === 'neoforge') return ['neoforge-' + loaderVersion, mc + '-neoforge-' + label, mc + '-forge-' + label, 'neoforge-' + label];
  return [];
}

function tailLines(text, count) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return lines.slice(-count).join(' | ');
}

function runInstallerProcess(javaPath, args, opts) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(javaPath, args, {
        cwd: opts.cwd,
        env: opts.env || process.env,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
    } catch (e) {
      reject(new Error('Не удалось запустить установщик: ' + e.message));
      return;
    }
    let output = '';
    let settled = false;
    let lineBuf = '';
    const onLine = opts.onLine || null;
    const handleChunk = (chunk) => {
      output += chunk.toString('utf8');
      if (output.length > 120000) output = output.slice(-120000);
      if (!onLine) return;
      lineBuf += chunk.toString('utf8');
      const parts = lineBuf.split(/\r?\n/);
      lineBuf = parts.pop() || '';
      for (const line of parts) {
        const t = line.trim();
        if (t) onLine(t);
      }
    };
    if (child.stdout) child.stdout.on('data', handleChunk);
    if (child.stderr) child.stderr.on('data', handleChunk);
    const signal = opts.signal;
    const onAbort = () => {
      killTree(child);
    };
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
    };
    const finish = (err, code) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) {
        reject(err);
        return;
      }
      if (signal && signal.aborted) {
        reject(abortError());
        return;
      }
      resolve({ code, output });
    };
    child.on('error', (e) => finish(new Error('Не удалось запустить установщик: ' + e.message)));
    child.on('close', (code) => finish(null, code == null ? -1 : code));
  });
}

async function installProfileLoader(ctx, instance, reporter, signal, range) {
  const R = range || [0, 100];
  const span = R[1] - R[0];
  const sec = (a, b) => makeSection(reporter, R[0] + (span * a) / 100, R[0] + (span * b) / 100);
  const loader = instance.loader;
  let s = sec(0, 8);
  s.phase('Получение профиля ' + (loader === 'quilt' ? 'Quilt' : 'Fabric'));
  const profile = await getLoaderProfile(ctx, loader, instance.mcVersion, instance.loaderVersion);
  saveVersionJson(ctx, profile.id, profile);
  s.set(1);
  s = sec(8, 95);
  s.phase('Скачивание библиотек загрузчика');
  const osInfo = getOsInfo();
  const libs = collectLibraries(profile, osInfo, {});
  const seenDest = new Set();
  const items = [];
  for (const art of libs.classpath.concat(libs.natives)) {
    if (!art.url) continue;
    const dest = path.join(ctx.paths.libraries, art.path);
    const key = dest.toLowerCase();
    if (seenDest.has(key)) continue;
    seenDest.add(key);
    items.push({ url: art.url, dest, sha1: art.sha1, size: art.size });
  }
  await downloadMany(items, {
    concurrency: 10,
    signal,
    onProgress: (p) => s.set(p.frac, p.bytes, p.totalBytes)
  });
  s.set(1);
  s = sec(95, 100);
  s.phase('Завершение установки');
  s.set(1);
  return { versionId: profile.id };
}

async function installInstallerLoader(ctx, instance, reporter, signal, range) {
  const R = range || [0, 100];
  const span = R[1] - R[0];
  const sec = (a, b) => makeSection(reporter, R[0] + (span * a) / 100, R[0] + (span * b) / 100);
  const loader = instance.loader;
  const mc = instance.mcVersion;
  const loaderTitle = loader === 'forge' ? 'Forge' : 'NeoForge';
  const legacyNeo = loader === 'neoforge' && neoForgeLegacySupported(mc);
  const version = loader === 'forge' ? instance.loaderVersion : instance.loaderVersion;
  const url = loader === 'forge' ? forgeInstallerUrl(version) : neoForgeInstallerUrl(version, legacyNeo);

  let s = sec(0, 3);
  s.phase('Скачивание установщика ' + loaderTitle);
  ensureDir(ctx.paths.installers);
  const safeName = (loader === 'forge' ? 'forge-' : 'neoforge-') + version.replace(/[^0-9A-Za-z._-]/g, '_') + '-installer.jar';
  const installerPath = path.join(ctx.paths.installers, safeName);
  let latestBytes = 0;
  let latestTotal = 0;
  await downloadFile(url, installerPath, {
    signal,
    retries: 3,
    onBytes: (delta, total) => {
      latestBytes += delta;
      if (total) latestTotal = total;
      s.set(latestTotal > 0 ? clamp01(latestBytes / latestTotal) : 0, latestBytes, latestTotal);
    }
  });
  s.set(1);
  ensureInstallerEnv(ctx);

  const mcJson = await getVersionJson(ctx, mc);
  let javaMajor = mcJson && mcJson.javaVersion && mcJson.javaVersion.majorVersion;
  if (!javaMajor) javaMajor = inferJavaMajor(mc);
  s = sec(3, 30);
  s.phase('Подготовка Java ' + javaMajor + ' для установщика');
  const java = await ensureJava(ctx, javaMajor, reporter, signal, [R[0] + span * 0.03, R[0] + span * 0.30]);
  s.set(1);

  const before = new Set(listVersionIds(ctx));
  const startMs = Date.now();
  s = sec(30, 96);
  const phaseFrom = R[0] + span * 0.30;
  const phaseTo = R[0] + span * 0.96;
  s.phase('Установка ' + loaderTitle);
  let stageText = 'Установка ' + loaderTitle;
  let lastStageAt = 0;
  const onLine = (line) => {
    if (!reporter) return;
    if (line.length > 120) return;
    if (!/(download|extract|consider|patch|process|install|build|deobf|mapping|write|resolv|inject|transform)/i.test(line)) return;
    const now = Date.now();
    if (now - lastStageAt < 900) return;
    lastStageAt = now;
    stageText = line;
    reporter.phase(loaderTitle + ': ' + line, phaseFrom, phaseTo);
  };
  // Установщик Forge/NeoForge создаёт временные каталоги в java.io.tmpdir. В некоторых
  // окружениях Java 25 получает AccessDenied при записи в системный %TEMP%, поэтому
  // перенаправляем временную папку внутрь данных лаунчера (и для дочерних JVM тоже).
  const tmpDir = path.join(ctx.paths.dataDir, 'tmp');
  ensureDir(tmpDir);
  const tmpOpt = '-Djava.io.tmpdir="' + tmpDir + '"';
  const installerEnv = Object.assign({}, process.env, {
    JAVA_TOOL_OPTIONS: (process.env.JAVA_TOOL_OPTIONS ? process.env.JAVA_TOOL_OPTIONS + ' ' : '') + tmpOpt
  });
  const args = ['-Djava.awt.headless=true', '-Djava.io.tmpdir=' + tmpDir, '-jar', installerPath, '--installClient=' + ctx.paths.dataDir];
  let res;
  try {
    res = await runInstallerProcess(java.path, args, { cwd: ctx.paths.dataDir, signal, onLine, env: installerEnv });
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    throw new Error('Не удалось запустить установщик ' + loaderTitle + ': ' + e.message);
  }
  if (res.code !== 0) {
    const tail = tailLines(res.output, 6);
    throw new Error('Установщик ' + loaderTitle + ' завершился с ошибкой (код ' + res.code + ')' + (tail ? ': ' + tail : ''));
  }
  if (/There was an error during installation|There is no Minecraft launcher profile/i.test(res.output)) {
    throw new Error('Установщик ' + loaderTitle + ' сообщил об ошибке: ' + tailLines(res.output, 4));
  }
  let versionId = detectNewVersion(ctx, before, mc, startMs);
  if (!versionId) {
    for (const cand of fallbackVersionIds(mc, loader, instance.loaderVersion)) {
      if (fileExists(ctx.paths.versionJson(cand))) {
        versionId = cand;
        break;
      }
    }
  }
  if (!versionId) {
    throw new Error('Установщик ' + loaderTitle + ' завершился, но версия загрузчика не найдена. ' + tailLines(res.output, 4));
  }
  s.set(1);
  return { versionId };
}

export function inferJavaMajor(mcVersion) {
  const v = String(mcVersion || '');
  if (/^\d+\.\d+\.\d+$/.test(v) && Number(v.split('.')[0]) >= 26) return 25;
  if (v === '1.17.1' || v === '1.17') return 16;
  const m = /^1\.(\d+)(?:\.(\d+))?/.exec(v);
  if (m) {
    const minor = Number(m[1]);
    const patch = m[2] == null ? 0 : Number(m[2]);
    // 1.20.5+ and every 1.21+ version require Java 21.
    if (minor >= 21 || (minor === 20 && patch >= 5)) return 21;
    if (minor >= 17) return 17;
    return 8;
  }
  return 8;
}

export function ensureInstallerEnv(ctx) {
  const lp = path.join(ctx.paths.dataDir, 'launcher_profiles.json');
  if (!fileExists(lp)) {
    try {
      writeJsonSync(lp, { profiles: {}, settings: {}, version: 3 });
    } catch {}
  }
}

export async function installLoader(ctx, instance, reporter, signal, range) {
  const R = range || [0, 100];
  const loader = instance.loader;
  if (!loader || loader === 'vanilla') {
    return { versionId: instance.mcVersion };
  }
  if (loader === 'fabric' || loader === 'quilt') {
    return installProfileLoader(ctx, instance, reporter, signal, R);
  }
  return installInstallerLoader(ctx, instance, reporter, signal, R);
}

export async function installInstance(ctx, instance, reporter, signal, range) {
  ensureDir(ctx.paths.instanceDir(instance.id));
  const gameDir = ctx.paths.instanceDir(instance.id);
  const R = Array.isArray(range) && range.length === 2 ? range : [0, 100];
  const from = Number.isFinite(Number(R[0])) ? Number(R[0]) : 0;
  const to = Number.isFinite(Number(R[1])) ? Number(R[1]) : 100;
  const at = (x, y) => [from + (to - from) * x, from + (to - from) * y];
  if (!instance.loader || instance.loader === 'vanilla') {
    const info = await installVanilla(ctx, instance.mcVersion, reporter, signal, [from, to], { gameDir });
    return { versionId: info.versionId };
  }
  await installVanilla(ctx, instance.mcVersion, reporter, signal, at(0, 0.6), { gameDir });
  const info = await installLoader(ctx, instance, reporter, signal, at(0.6, 1));
  return { versionId: info.versionId };
}
