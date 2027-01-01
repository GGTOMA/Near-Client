import path from 'node:path';
import { fetchJson, fetchText } from './http.js';
import { ensureDir, writeJsonSync, readJsonSync, compareVersionStrings } from './util.js';

export const FABRIC_META = 'https://meta.fabricmc.net/v2';
export const QUILT_META = 'https://meta.quiltmc.org/v3';
export const FORGE_MAVEN = 'https://maven.minecraftforge.net';
export const NEOFORGE_MAVEN = 'https://maven.neoforged.net/releases';
export const QUILT_MAVEN = 'https://maven.quiltmc.org/repository/release';
export const FABRIC_MAVEN = 'https://maven.fabricmc.net';

const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const MEM_TTL = 10 * 60 * 1000;
const FILE_TTL = 10 * 60 * 1000;
const PRERELEASE_RE = /(alpha|beta|rc|pre|snapshot|dev)/i;

export async function getManifest(ctx, force = false) {
  if (!force && ctx._manifest && Date.now() - ctx._manifestAt < MEM_TTL) return ctx._manifest;
  const cacheFile = path.join(ctx.paths.meta, 'version_manifest_v2.json');
  const cached = readJsonSync(cacheFile, null);
  if (!force && cached && cached.data && Date.now() - cached.fetchedAt < FILE_TTL) {
    ctx._manifest = cached.data;
    ctx._manifestAt = Date.now();
    return cached.data;
  }
  try {
    const data = await fetchJson(MANIFEST_URL, { timeoutMs: 30000 });
    ensureDir(ctx.paths.meta);
    writeJsonSync(cacheFile, { fetchedAt: Date.now(), data });
    ctx._manifest = data;
    ctx._manifestAt = Date.now();
    return data;
  } catch (e) {
    if (cached && cached.data) {
      ctx._manifest = cached.data;
      ctx._manifestAt = Date.now();
      return cached.data;
    }
    throw new Error('Не удалось получить список версий Minecraft: ' + e.message);
  }
}

export async function listVersions(ctx, force = false) {
  const m = await getManifest(ctx, force);
  return {
    latest: m.latest || {},
    versions: (m.versions || []).map((v) => ({ id: v.id, type: v.type, releaseTime: v.releaseTime, url: v.url }))
  };
}

export function saveVersionJson(ctx, id, json) {
  ensureDir(ctx.paths.versionDir(id));
  writeJsonSync(ctx.paths.versionJson(id), json);
}

export async function getVersionJson(ctx, id) {
  const local = readJsonSync(ctx.paths.versionJson(id), null);
  if (local && local.id) return local;
  const manifest = await getManifest(ctx);
  const entry = (manifest.versions || []).find((v) => v.id === id);
  if (!entry || !entry.url) throw new Error('Версия ' + id + ' не найдена в списке Mojang');
  const json = await fetchJson(entry.url, { timeoutMs: 30000 });
  if (!json || !json.id) throw new Error('Некорректные данные версии ' + id);
  saveVersionJson(ctx, id, json);
  return json;
}

function finalizeLoaderItems(items) {
  const seen = new Set();
  const out = [];
  for (const it of items) {
    if (!it || !it.id || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
  }
  out.sort((a, b) => compareVersionStrings(String(b.sortKey || b.id), String(a.sortKey || a.id)));
  for (const it of out) delete it.sortKey;
  const rec = out.find((x) => x.stable) || out[0];
  if (!rec) return [];
  rec.recommended = true;
  return [rec].concat(out.filter((x) => x !== rec));
}

export async function getFabricLoaders(ctx, mcVersion) {
  let raw;
  try {
    raw = await fetchJson(FABRIC_META + '/versions/loader/' + encodeURIComponent(mcVersion), { timeoutMs: 25000 });
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const items = [];
  for (const entry of raw) {
    const l = entry && entry.loader ? entry.loader : entry;
    const version = typeof l === 'string' ? l : l && (l.version || l.id);
    if (!version) continue;
    const stable = l && typeof l.stable === 'boolean' ? l.stable : !PRERELEASE_RE.test(version);
    items.push({ id: version, label: version, stable, sortKey: version });
  }
  return finalizeLoaderItems(items);
}

const QUILT_MAVEN_BASE = 'https://maven.quiltmc.org/repository/release';

async function quiltSupportsMc(mcVersion) {
  const major = parseInt(String(mcVersion).split('.')[0], 10);
  // Minecraft 26.1+ поставляется без обфускации: intermediary для них не обязателен.
  if (Number.isFinite(major) && major >= 26) return true;
  // Quilt Loader работает поверх Fabric Intermediary, т.е. поддерживает 1.14+.
  try {
    const res = await fetch(
      FABRIC_MAVEN + '/net/fabricmc/intermediary/' + encodeURIComponent(mcVersion) + '/intermediary-' + encodeURIComponent(mcVersion) + '.jar',
      { method: 'HEAD', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'NearClient/1.0.0' } }
    );
    return res.ok;
  } catch {
    return false;
  }
}

function quiltJava17OrLater(mcVersion) {
  const m = /^1\.(\d+)/.exec(String(mcVersion || ''));
  if (m) return Number(m[1]) >= 18;
  const major = parseInt(String(mcVersion || ''), 10);
  return Number.isFinite(major) && major >= 26;
}

// Список версий Quilt Loader берём из maven.quiltmc.org: это тот же источник, из которого
// Quilt Meta собирает свой список, но он доступен даже там, где meta.quiltmc.org заблокирован.
export async function getQuiltLoaders(ctx, mcVersion) {
  if (!ctx._quiltCache) ctx._quiltCache = new Map();
  const hit = ctx._quiltCache.get(mcVersion);
  if (hit && Date.now() - hit.at < MEM_TTL) return hit.data;
  let versions = [];
  try {
    const xml = await fetchText(QUILT_MAVEN_BASE + '/org/quiltmc/quilt-loader/maven-metadata.xml', { timeoutMs: 30000 });
    const re = /<version>([^<]+)<\/version>/g;
    let m;
    while ((m = re.exec(xml))) versions.push(m[1].trim());
  } catch {
    return [];
  }
  if (!versions.length || !(await quiltSupportsMc(mcVersion))) {
    ctx._quiltCache.set(mcVersion, { at: Date.now(), data: [] });
    return [];
  }
  const items = [];
  const seen = new Set();
  for (const v of versions) {
    if (!v || seen.has(v)) continue;
    seen.add(v);
    items.push({ id: v, label: v, stable: !PRERELEASE_RE.test(v), sortKey: v });
  }
  items.sort((a, b) => compareVersionStrings(String(b.sortKey), String(a.sortKey)));
  for (const it of items) delete it.sortKey;
  // Quilt Loader версионно-независим, поэтому рекомендуем самую свежую сборку:
  // она точно умеет работать с новейшими версиями игры (стабильные 0.30.x могут отставать).
  items[0].recommended = true;
  ctx._quiltCache.set(mcVersion, { at: Date.now(), data: items });
  return items;
}

async function getForgeMetadata(ctx) {
  if (ctx._forgeMeta && Date.now() - ctx._forgeMetaAt < MEM_TTL) return ctx._forgeMeta;
  // Maven metadata for Forge is a large file on a sometimes slow host: give it more time.
  const xml = await fetchText(FORGE_MAVEN + '/net/minecraftforge/forge/maven-metadata.xml', { timeoutMs: 90000 });
  const versions = [];
  const re = /<version>([^<]+)<\/version>/g;
  let m;
  while ((m = re.exec(xml))) versions.push(m[1].trim());
  ctx._forgeMeta = versions;
  ctx._forgeMetaAt = Date.now();
  return versions;
}

export async function getForgeLoaders(ctx, mcVersion) {
  let all;
  try {
    all = await getForgeMetadata(ctx);
  } catch {
    return [];
  }
  const prefix = mcVersion + '-';
  const items = [];
  for (const full of all) {
    if (!full.startsWith(prefix)) continue;
    const label = full.slice(prefix.length);
    if (!label) continue;
    items.push({ id: full, label, stable: !PRERELEASE_RE.test(label), sortKey: label });
  }
  return finalizeLoaderItems(items);
}

export function neoForgeLegacySupported(mcVersion) {
  return String(mcVersion) === '1.20.1';
}

export function neoForgePrefix(mcVersion) {
  const parts = String(mcVersion).split('.');
  const isLegacyScheme = parts[0] === '1';
  const rest = isLegacyScheme ? parts.slice(1) : parts.slice();
  if (isLegacyScheme) {
    if (rest.length === 1) rest.push('0');
  } else {
    if (rest.length < 3) rest.push('0');
  }
  return rest.join('.') + '.';
}

async function getNeoForgeMetadata(ctx) {
  if (ctx._neoMeta && Date.now() - ctx._neoMetaAt < MEM_TTL) return ctx._neoMeta;
  const result = { modern: [], legacy: [] };
  async function readVersions(url) {
    const xml = await fetchText(url, { timeoutMs: 90000 });
    const out = [];
    const re = /<version>([^<]+)<\/version>/g;
    let m;
    while ((m = re.exec(xml))) out.push(m[1].trim());
    return out;
  }
  try {
    result.modern = await readVersions(NEOFORGE_MAVEN + '/net/neoforged/neoforge/maven-metadata.xml');
  } catch {}
  try {
    result.legacy = await readVersions(NEOFORGE_MAVEN + '/net/neoforged/forge/maven-metadata.xml');
  } catch {}
  if (!result.modern.length && !result.legacy.length) throw new Error('Не удалось получить список NeoForge');
  ctx._neoMeta = result;
  ctx._neoMetaAt = Date.now();
  return result;
}

export async function getNeoForgeLoaders(ctx, mcVersion) {
  let meta;
  try {
    meta = await getNeoForgeMetadata(ctx);
  } catch {
    return [];
  }
  const items = [];
  const prefix = neoForgePrefix(mcVersion);
  for (const v of meta.modern) {
    if (!v.startsWith(prefix)) continue;
    items.push({ id: v, label: v, stable: !PRERELEASE_RE.test(v), sortKey: v, legacy: false });
  }
  if (neoForgeLegacySupported(mcVersion)) {
    const lp = mcVersion + '-';
    for (const v of meta.legacy) {
      if (!v.startsWith(lp)) continue;
      const label = v.slice(lp.length);
      items.push({ id: v, label: label, stable: !PRERELEASE_RE.test(label), sortKey: label, legacy: true });
    }
  }
  return finalizeLoaderItems(items);
}

export async function listLoaders(ctx, mcVersion) {
  if (!mcVersion) return { fabric: [], quilt: [], forge: [], neoforge: [] };
  if (!ctx._loadersCache) ctx._loadersCache = new Map();
  const hit = ctx._loadersCache.get(mcVersion);
  if (hit && Date.now() - hit.at < MEM_TTL) return hit.data;
  const [fabric, quilt, forge, neoforge] = await Promise.all([
    getFabricLoaders(ctx, mcVersion).catch(() => []),
    getQuiltLoaders(ctx, mcVersion).catch(() => []),
    getForgeLoaders(ctx, mcVersion).catch(() => []),
    getNeoForgeLoaders(ctx, mcVersion).catch(() => [])
  ]);
  const data = { fabric, quilt, forge, neoforge };
  ctx._loadersCache.set(mcVersion, { at: Date.now(), data });
  return data;
}

async function buildQuiltProfileFromMaven(ctx, mcVersion, loaderVersion) {
  const loaderMeta = await fetchJson(
    QUILT_MAVEN_BASE + '/org/quiltmc/quilt-loader/' + encodeURIComponent(loaderVersion) + '/quilt-loader-' + encodeURIComponent(loaderVersion) + '.json',
    { timeoutMs: 20000 }
  );
  if (!loaderMeta || !loaderMeta.libraries) throw new Error('Версия Quilt Loader ' + loaderVersion + ' не найдена');
  let mcJson = null;
  try {
    mcJson = await getVersionJson(ctx, mcVersion);
  } catch {}
  const libraries = [];
  for (const key of ['common', 'client']) {
    for (const lib of loaderMeta.libraries[key] || []) {
      if (lib && lib.name) libraries.push({ name: lib.name, url: lib.url || QUILT_MAVEN_BASE + '/' });
    }
  }
  libraries.push({ name: 'org.quiltmc:quilt-loader:' + loaderVersion, url: QUILT_MAVEN_BASE + '/' });
  const major = parseInt(String(mcVersion).split('.')[0], 10);
  // 1.14–1.21.x обфусцированы: Quilt Loader'у нужны hashed и intermediary.
  // Minecraft 26.1+ не обфусцирован, поэтому дополнительных библиотек не требуется.
  if (!(Number.isFinite(major) && major >= 26)) {
    libraries.push({ name: 'org.quiltmc:hashed:' + mcVersion, url: QUILT_MAVEN_BASE + '/' });
    libraries.push({ name: 'net.fabricmc:intermediary:' + mcVersion, url: FABRIC_MAVEN + '/' });
  }
  const args = { game: [] };
  if (quiltJava17OrLater(mcVersion)) args.jvm = ['-XX:+UnlockDiagnosticVMOptions', '-XX:-UseBASE64Intrinsics'];
  const now = new Date().toISOString();
  return {
    id: 'quilt-loader-' + loaderVersion + '-' + mcVersion,
    inheritsFrom: mcVersion,
    type: 'release',
    mainClass: (loaderMeta.mainClass && loaderMeta.mainClass.client) || 'org.quiltmc.loader.impl.launch.knot.KnotClient',
    arguments: args,
    libraries,
    releaseTime: (mcJson && mcJson.releaseTime) || now,
    time: (mcJson && mcJson.time) || now
  };
}

export async function getLoaderProfile(ctx, loader, mcVersion, loaderVersion) {
  if (loader === 'quilt') {
    let json = null;
    try {
      json = await fetchJson(
        QUILT_META + '/versions/loader/' + encodeURIComponent(mcVersion) + '/' + encodeURIComponent(loaderVersion) + '/profile/json',
        { timeoutMs: 8000 }
      );
    } catch {}
    if (json && json.id) return json;
    // Официальный meta.quiltmc.org может быть недоступен (в т.ч. из-за блокировок) —
    // собираем эквивалентный профиль из метаданных quilt-loader в Maven.
    return buildQuiltProfileFromMaven(ctx, mcVersion, loaderVersion);
  }
  const url = FABRIC_META + '/versions/loader/' + encodeURIComponent(mcVersion) + '/' + encodeURIComponent(loaderVersion) + '/profile/json';
  const json = await fetchJson(url, { timeoutMs: 30000 });
  if (!json || !json.id) throw new Error('Загрузчик не вернул профиль версии');
  return json;
}

export function forgeInstallerUrl(version) {
  return FORGE_MAVEN + '/net/minecraftforge/forge/' + encodeURIComponent(version) + '/forge-' + encodeURIComponent(version) + '-installer.jar';
}

export function neoForgeInstallerUrl(version, legacy) {
  if (legacy) {
    return NEOFORGE_MAVEN + '/net/neoforged/forge/' + encodeURIComponent(version) + '/forge-' + encodeURIComponent(version) + '-installer.jar';
  }
  return NEOFORGE_MAVEN + '/net/neoforged/neoforge/' + encodeURIComponent(version) + '/neoforge-' + encodeURIComponent(version) + '-installer.jar';
}
