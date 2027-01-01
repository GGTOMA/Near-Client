import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import AdmZip from 'adm-zip';
import { downloadFile } from './http.js';
import { ensureDir, fileExists, parseJavaVersionOutput } from './util.js';

const PROBE_CACHE_MS = 60 * 1000;
const MOD_SCAN_CACHE = new Map();
const JAVA_EXE = process.platform === 'win32' ? 'java.exe' : 'java';

export function javaHomeOf(javaPath) {
  return path.dirname(path.dirname(javaPath));
}

function probeJava(javaPath) {
  return new Promise((resolve) => {
    if (!javaPath || !fileExists(javaPath)) {
      resolve(null);
      return;
    }
    execFile(javaPath, ['-version'], { windowsHide: true, timeout: 10000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      const text = String(stderr || '') + '\n' + String(stdout || '');
      const parsed = parseJavaVersionOutput(text);
      if (!parsed || !parsed.major) {
        resolve(null);
        return;
      }
      resolve({ path: javaPath, version: parsed.version, major: parsed.major, output: text.trim() });
    });
  });
}

function pathKey(p) {
  const resolved = (() => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } })();
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function scanDirs(root, pattern) {
  const out = [];
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (pattern && !pattern.test(e.name)) continue;
    const exe = path.join(root, e.name, 'bin', JAVA_EXE);
    if (fileExists(exe)) out.push(exe);
  }
  return out;
}

export function listJavaCandidates(ctx) {
  const candidates = [];
  const add = (p, source) => {
    if (p && fileExists(p)) candidates.push({ path: p, source });
  };
  add(ctx.settings.javaPath, 'manual');
  let runtimeDirs = [];
  try {
    runtimeDirs = fs.readdirSync(ctx.paths.runtime, { withFileTypes: true }).filter((e) => e.isDirectory() && /^java-/.test(e.name)).map((e) => e.name);
  } catch {}
  runtimeDirs.sort();
  for (const d of runtimeDirs) {
    add(path.join(ctx.paths.runtime, d, 'bin', JAVA_EXE), 'runtime');
  }
  if (process.env.JAVA_HOME) add(path.join(process.env.JAVA_HOME, 'bin', JAVA_EXE), 'java_home');
  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const d of pathDirs) {
    const exe = path.join(d, JAVA_EXE);
    if (fileExists(exe)) candidates.push({ path: exe, source: 'path' });
  }
  const roots = [];
  const pf = process.env.ProgramFiles || process.env.PROGRAMFILES;
  const pf86 = process.env['ProgramFiles(x86)'] || process.env.PROGRAMFILES;
  const lad = process.env.LOCALAPPDATA;
  if (pf) {
    roots.push({ dir: path.join(pf, 'Java'), pattern: /^jdk/i });
    roots.push({ dir: path.join(pf, 'Eclipse Adoptium'), pattern: /^jdk/i });
    roots.push({ dir: path.join(pf, 'AdoptOpenJDK'), pattern: /^jdk/i });
    roots.push({ dir: path.join(pf, 'Microsoft'), pattern: /^jdk/i });
    roots.push({ dir: path.join(pf, 'Zulu'), pattern: /^zulu/i });
    roots.push({ dir: path.join(pf, 'BellSoft'), pattern: /^Liberica/i });
    roots.push({ dir: path.join(pf, 'Amazon Corretto'), pattern: /^jdk/i });
    roots.push({ dir: path.join(pf, 'Semeru'), pattern: /^jdk/i });
  }
  if (pf86) roots.push({ dir: path.join(pf86, 'Java'), pattern: /^jdk/i });
  if (lad) {
    roots.push({ dir: path.join(lad, 'Programs', 'Eclipse Adoptium'), pattern: /^jdk/i });
    roots.push({ dir: path.join(lad, 'Programs', 'Microsoft'), pattern: /^jdk/i });
  }
  for (const r of roots) {
    for (const exe of scanDirs(r.dir, r.pattern)) candidates.push({ path: exe, source: 'common' });
  }
  const seen = new Set();
  const unique = [];
  for (const c of candidates) {
    const key = pathKey(c.path);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(c);
  }
  return unique;
}

export async function detectJava(ctx, force = false) {
  if (!force && ctx._javaCache && Date.now() - ctx._javaCacheAt < PROBE_CACHE_MS) return ctx._javaCache;
  const candidates = listJavaCandidates(ctx);
  const results = [];
  for (const c of candidates) {
    const info = await probeJava(c.path);
    if (info) results.push({ path: info.path, version: info.version, major: info.major, source: c.source });
  }
  results.sort((a, b) => b.major - a.major || a.path.localeCompare(b.path));
  ctx._javaCache = results;
  ctx._javaCacheAt = Date.now();
  return results;
}

export function invalidateJavaCache(ctx) {
  ctx._javaCacheAt = 0;
}

function adoptiumUrl(major) {
  const osName = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  const arch = process.arch === 'ia32' ? 'x86' : process.arch === 'arm64' ? 'aarch64' : 'x64';
  return 'https://api.adoptium.net/v3/binary/latest/' + major + '/ga/' + osName + '/' + arch + '/jre/hotspot/normal/eclipse';
}

function findJavaHome(dir, depth) {
  if (depth > 4) return null;
  if (fileExists(path.join(dir, 'bin', JAVA_EXE))) return dir;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const found = findJavaHome(path.join(dir, e.name), depth + 1);
    if (found) return found;
  }
  return null;
}

async function findCachedRuntime(ctx, major) {
  const dir = ctx.paths.java(major);
  const exe = path.join(dir, 'bin', JAVA_EXE);
  if (fileExists(exe)) {
    const info = await probeJava(exe);
    if (info && info.major === major) return { path: exe, version: info.version, major: info.major, required: major, source: 'runtime' };
  }
  return null;
}

export async function downloadJava(ctx, major, reporter, signal, range) {
  const from = range ? range[0] : 0;
  const to = range ? range[1] : 100;
  // keep numeric ranges simple: helper returns [x, y]
  const rng = (a, b) => [from + (to - from) * a, from + (to - from) * b];
  if (reporter) reporter.phase('Скачивание Java ' + major, rng(0, 0.75)[0], rng(0, 0.75)[1]);
  ensureDir(ctx.paths.runtimeCache);
  const url = adoptiumUrl(major);
  const zipPath = path.join(ctx.paths.runtimeCache, 'temurin-' + major + '-' + process.arch + '.zip');
  let got = 0;
  let total = 0;
  await downloadFile(url, zipPath, {
    signal,
    retries: 3,
    onBytes: (delta, t) => {
      got += delta;
      if (t) total = t;
      if (reporter) {
        const r = rng(0, 0.75);
        const frac = total > 0 ? Math.min(1, got / total) : 0;
        reporter.set(frac, got, total);
      }
    }
  });
  if (reporter) reporter.set(1, got, total || got);
  if (reporter) reporter.phase('Распаковка Java ' + major, rng(0.75, 1)[0], rng(0.75, 1)[1]);
  const target = ctx.paths.java(major);
  const tmpDir = path.join(ctx.paths.runtime, 'java-' + major + '-tmp-' + Date.now());
  ensureDir(tmpDir);
  try {
    const zip = new AdmZip(zipPath);
    zip.extractAllTo(tmpDir, true);
    if (reporter) reporter.set(0.8, 0, 0);
    const home = findJavaHome(tmpDir, 0);
    if (!home) throw new Error('В архиве Java не найден исполняемый файл');
    try { fs.rmSync(target, { recursive: true, force: true }); } catch {}
    fs.renameSync(home, target);
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
  const exe = path.join(target, 'bin', JAVA_EXE);
  const info = await probeJava(exe);
  if (!info) throw new Error('Загруженная Java не запускается');
  if (reporter) reporter.set(1, 0, 0);
  invalidateJavaCache(ctx);
  return { path: exe, version: info.version, major: info.major, required: major, source: 'downloaded' };
}

// Java требует, чтобы байткод класса был не новее самой JVM. Моды (например, C2ME OCL)
// иногда собраны под Java 25, хотя сама игра просит Java 21. Сканируем jar'ы в mods:
// берём максимальную major-версию class-файла, пропуская META-INF/versions (multi-release).
export function classMajorToJavaMajor(classMajor) {
  const n = Number(classMajor);
  if (!Number.isFinite(n) || n < 45) return 0;
  return n - 44;
}

export function javaMajorForClassFile(buf) {
  if (!buf || buf.length < 8) return 0;
  if (buf[0] !== 0xca || buf[1] !== 0xfe || buf[2] !== 0xba || buf[3] !== 0xbe) return 0;
  return buf.readUInt16BE(6);
}

export function scanJarJavaRequirement(jarPath) {
  let zip;
  try { zip = new AdmZip(jarPath); } catch { return { classMajor: 0, javaMajor: 0 }; }
  let max = 0;
  let entries;
  try { entries = zip.getEntries(); } catch { return { classMajor: 0, javaMajor: 0 }; }
  for (const entry of entries) {
    if (!entry || entry.isDirectory) continue;
    const name = String(entry.entryName || '').replace(/\\/g, '/');
    if (!name.endsWith('.class')) continue;
    if (name.startsWith('META-INF/versions/')) continue;
    let data;
    try { data = entry.getData(); } catch { continue; }
    const major = javaMajorForClassFile(data);
    if (major > max) max = major;
  }
  return { classMajor: max, javaMajor: classMajorToJavaMajor(max) };
}

export function scanModsJavaRequirement(modsDir, cache) {
  const out = { javaMajor: 0, classMajor: 0, files: [], scanned: 0 };
  let names;
  try {
    names = fs.readdirSync(modsDir).filter((n) => /\.jar$/i.test(n)).sort();
  } catch {
    return out;
  }
  const store = cache || MOD_SCAN_CACHE;
  let signature = '';
  for (const n of names) {
    try {
      const st = fs.statSync(path.join(modsDir, n));
      signature += n + ':' + st.size + ':' + Math.round(st.mtimeMs) + '|';
    } catch { signature += n + ':missing|'; }
  }
  const hit = store.get(modsDir);
  if (hit && hit.signature === signature) return Object.assign({}, hit.value, { files: hit.value.files.slice() });
  for (const n of names) {
    const res = scanJarJavaRequirement(path.join(modsDir, n));
    out.scanned++;
    if (res.classMajor > out.classMajor) {
      out.classMajor = res.classMajor;
      out.javaMajor = res.javaMajor;
      out.files = [{ fileName: n, classMajor: res.classMajor, javaMajor: res.javaMajor }];
    } else if (res.classMajor && res.classMajor === out.classMajor) {
      out.files.push({ fileName: n, classMajor: res.classMajor, javaMajor: res.javaMajor });
    }
  }
  store.set(modsDir, { signature, value: { javaMajor: out.javaMajor, classMajor: out.classMajor, files: out.files.map((f) => Object.assign({}, f)), scanned: out.scanned } });
  return out;
}

export function findJavaForMajor(detected, required, allowNewer = false) {
  const list = Array.isArray(detected) ? detected.filter((j) => j && Number.isFinite(Number(j.major))) : [];
  const exact = list.find((j) => Number(j.major) === required);
  if (exact) return exact;
  if (!allowNewer) return null;
  const newer = list.filter((j) => Number(j.major) > required).sort((a, b) => Number(a.major) - Number(b.major));
  return newer[0] || null;
}

export async function ensureJava(ctx, major, reporter, signal, range, opts = {}) {
  const required = Number(major) || 21;
  const manual = ctx.settings.javaPath;
  if (manual && fileExists(manual)) {
    const info = await probeJava(manual);
    // Ручной выбор уважаем, только если выбранная Java не старее требуемой:
    // иначе игра/моды упадут с UnsupportedClassVersionError.
    if (info && info.major >= required) return { path: manual, version: info.version, major: info.major, required, source: 'manual' };
  }
  const cached = await findCachedRuntime(ctx, required);
  if (cached) return cached;
  const detected = await detectJava(ctx);
  const exact = findJavaForMajor(detected, required, false);
  if (exact) return { path: exact.path, version: exact.version, major: exact.major, required, source: exact.source };
  if (!ctx.settings.autoDownloadJava) {
    const newer = findJavaForMajor(detected, required, true);
    if (newer) return { path: newer.path, version: newer.version, major: newer.major, required, source: newer.source, newer: true };
    let hint = '';
    if (opts.modsMajor && opts.modsMajor > (opts.gameMajor || 0)) {
      const files = Array.isArray(opts.modFiles) && opts.modFiles.length ? ' (' + opts.modFiles.slice(0, 2).map((f) => f.fileName).join(', ') + ')' : '';
      hint = ' Моды требуют Java ' + opts.modsMajor + files + ', игра рассчитана на Java ' + (opts.gameMajor || required) + '.';
    }
    throw new Error('Не найдена Java ' + required + '.' + hint + ' Установите Java ' + required + ' или включите автоматическую загрузку Java в настройках.');
  }
  return downloadJava(ctx, required, reporter, signal, range);
}
