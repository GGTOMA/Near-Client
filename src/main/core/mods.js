import path from 'node:path';
import { fetchJson } from './http.js';

// ---------------------------------------------------------------------------
// Провайдеры модов: Modrinth (открытый API v2) и CurseForge (официальный API v1
// с пользовательским ключом + прямые CDN-файлы для проверенных сборок).
// ---------------------------------------------------------------------------

export const MODRINTH_API = 'https://api.modrinth.com/v2';
export const CURSEFORGE_API = 'https://api.curseforge.com/v1';
export const CF_GAME_ID = 432;
export const CF_CLASS_MODS = 6;
export const CF_HASH_ALGO_SHA1 = 1;
export const MODRINTH_PAGE = 'https://modrinth.com/mod/';
export const CURSEFORGE_PAGE = 'https://www.curseforge.com/minecraft/mc-mods/';

export const CF_LOADER_TYPES = { forge: 1, fabric: 4, quilt: 5, neoforge: 6 };
export const MR_LOADERS = {
  fabric: ['fabric'],
  quilt: ['quilt', 'fabric'],
  forge: ['forge'],
  neoforge: ['neoforge']
};
// Метки загрузчика, которые CurseForge пишет в gameVersions файла.
export const CF_LOADER_LABELS = {
  forge: ['forge'],
  neoforge: ['neoforge'],
  fabric: ['fabric'],
  quilt: ['quilt', 'fabric']
};
// В gameVersions у CurseForge рядом с версией игры идут метки загрузчиков.
const CF_LOADER_LABEL_RE = /^(forge|neoforge|fabric|quilt|liteloader|rift|cauldron|risky|java)$/i;

const VALID_LOADERS = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'];
const MODRINTH_TTL = 5 * 60 * 1000;
const _mrCache = new Map();

export function normalizeLoader(raw) {
  const s = String(raw == null ? '' : raw).trim().toLowerCase();
  return VALID_LOADERS.includes(s) ? s : '';
}

export function modrinthBase() {
  return String(process.env.NEAR_CLIENT_MODRINTH_API || process.env.NLAUNCHER_MODRINTH_API || MODRINTH_API).replace(/\/+$/, '');
}

export function curseforgeBase() {
  return String(process.env.NEAR_CLIENT_CURSEFORGE_API || process.env.NLAUNCHER_CURSEFORGE_API || CURSEFORGE_API).replace(/\/+$/, '');
}

export function modrinthHeaders() {
  return { 'user-agent': 'NearClient/1.0.0 (Minecraft launcher)' };
}

// Безопасное имя файла: никаких ../ и разделителей пути из внешних данных.
export function safeFileName(name, fallback = 'mod.jar') {
  const raw = String(name == null ? '' : name).replace(/\\/g, '/');
  let base = raw.split('/').pop() || '';
  base = base.replace(/[<>:"|?*\u0000-\u001f]/g, '_').trim().replace(/[. ]+$/g, '');
  if (!base || base === '.' || base === '..') base = fallback;
  return base.slice(0, 180);
}

function stripSlash(s) {
  return String(s == null ? '' : s).replace(/^\/+|\/+$/g, '');
}

// ---------------------------------------------------------------------------
// Modrinth
// ---------------------------------------------------------------------------

export function normalizeModrinthHit(h) {
  return {
    source: 'modrinth',
    id: String((h && (h.project_id || h.id)) || ''),
    projectId: String((h && (h.project_id || h.id)) || ''),
    slug: String((h && h.slug) || ''),
    title: String((h && (h.title || h.slug)) || ''),
    description: String((h && h.description) || ''),
    author: String((h && h.author) || ''),
    iconUrl: (h && h.icon_url) || null,
    downloads: Number((h && h.downloads) || 0),
    follows: Number((h && h.follows) || 0),
    categories: Array.isArray(h && h.categories) ? h.categories.slice(0, 12) : [],
    versions: Array.isArray(h && h.versions) ? h.versions.slice(0, 60) : [],
    pageUrl: MODRINTH_PAGE + String((h && h.slug) || ''),
    license: String((h && (typeof h.license === 'string' ? h.license : h.license && (h.license.id || h.license.name))) || '')
  };
}

export function modrinthSearchFacets(opts = {}) {
  const facets = [['project_type:mod']];
  const loader = normalizeLoader(opts.loader);
  if (loader && loader !== 'vanilla') {
    const list = MR_LOADERS[loader] || [loader];
    facets.push(list.map((l) => 'categories:' + l));
  }
  const mc = String(opts.mcVersion == null ? '' : opts.mcVersion).trim();
  if (mc) facets.push(['versions:' + mc]);
  return facets;
}

export async function searchModrinth(opts = {}) {
  const limit = Math.max(1, Math.min(50, Number(opts.limit) || 20));
  const offset = Math.max(0, Number(opts.offset) || 0);
  const q = String(opts.query == null ? '' : opts.query).trim().slice(0, 100);
  const params = new URLSearchParams();
  if (q) params.set('query', q);
  params.set('limit', String(limit));
  params.set('offset', String(offset));
  params.set('index', q ? 'relevance' : 'downloads');
  params.set('facets', JSON.stringify(modrinthSearchFacets(opts)));
  const data = await fetchJson(modrinthBase() + '/search?' + params.toString(), {
    timeoutMs: 30000,
    signal: opts.signal,
    headers: modrinthHeaders()
  });
  const hits = Array.isArray(data && data.hits) ? data.hits : [];
  return {
    source: 'modrinth',
    total: Number(data && data.total_hits) || hits.length,
    hits: hits.map(normalizeModrinthHit)
  };
}

function versionDate(v) {
  const t = Date.parse((v && v.date_published) || '');
  return Number.isFinite(t) ? t : 0;
}

function versionTypeRank(type) {
  if (type === 'release') return 3;
  if (type === 'beta') return 2;
  if (type === 'alpha') return 1;
  return 0;
}

// Совместима ли версия с Minecraft/загрузчиком. Для Quilt допускается Fabric-версия.
export function isModrinthVersionCompatible(v, mcVersion, loader) {
  if (!v || !v.id || !Array.isArray(v.files) || !v.files.length) return false;
  const mc = String(mcVersion == null ? '' : mcVersion).trim();
  const ld = normalizeLoader(loader);
  const gvs = Array.isArray(v.game_versions) ? v.game_versions.map(String) : [];
  if (mc && !gvs.includes(mc)) return false;
  if (ld && ld !== 'vanilla') {
    const allowed = MR_LOADERS[ld] || [ld];
    const ls = Array.isArray(v.loaders) ? v.loaders.map((x) => String(x).toLowerCase()) : [];
    if (!ls.some((l) => allowed.includes(l))) return false;
  }
  return true;
}

// Чистая функция выбора версии — удобно тестировать без сети.
// preferFileNames: если такие файлы уже лежат в mods, выбираем версию с тем же
// именем — так повторная установка/починка не плодит дубликаты.
export function pickModrinthVersion(versions, opts = {}) {
  if (!Array.isArray(versions)) return null;
  const mcVersion = String(opts.mcVersion == null ? '' : opts.mcVersion).trim();
  const loader = normalizeLoader(opts.loader);
  if (opts.versionId) {
    return versions.find((v) => v && v.id === opts.versionId) || null;
  }
  const prefer = new Set();
  for (const n of (Array.isArray(opts.preferFileNames) ? opts.preferFileNames : (opts.preferFileNames ? [opts.preferFileNames] : []))) {
    const key = String(n || '').trim().toLowerCase();
    if (key) prefer.add(key);
  }
  const candidates = versions.filter((v) => isModrinthVersionCompatible(v, mcVersion, loader));
  if (!candidates.length) return null;
  const exactLoader = (v) => {
    if (!loader || loader === 'vanilla') return 0;
    const ls = Array.isArray(v.loaders) ? v.loaders.map((x) => String(x).toLowerCase()) : [];
    return ls.includes(loader) ? 1 : 0;
  };
  const hasPreferredFile = (v) => {
    if (!prefer.size) return 0;
    return (Array.isArray(v.files) ? v.files : []).some((f) => f && prefer.has(String(f.filename || '').toLowerCase())) ? 1 : 0;
  };
  candidates.sort((a, b) => {
    const pf = hasPreferredFile(b) - hasPreferredFile(a);
    if (pf) return pf;
    const ex = exactLoader(b) - exactLoader(a);
    if (ex) return ex;
    const rt = versionTypeRank(b.version_type) - versionTypeRank(a.version_type);
    if (rt) return rt;
    return versionDate(b) - versionDate(a);
  });
  return candidates[0];
}

export function normalizeModrinthDependencies(list) {
  return (Array.isArray(list) ? list : [])
    .filter((d) => d && typeof d === 'object')
    .map((d) => ({
      projectId: d.project_id == null ? '' : String(d.project_id),
      versionId: d.version_id == null ? '' : String(d.version_id),
      fileName: d.file_name == null ? '' : String(d.file_name),
      type: String(d.dependency_type || '').toLowerCase()
    }))
    .filter((d) => d.projectId || d.versionId);
}

export function normalizeModrinthVersion(v, project) {
  if (!v || !v.id) throw new Error('Некорректные данные версии Modrinth');
  const files = Array.isArray(v.files) ? v.files : [];
  const file = files.find((f) => f && f.primary) || files[0];
  if (!file || !file.url) throw new Error('У версии мода нет файла для скачивания');
  const p = project || {};
  const hashes = file.hashes || {};
  const sha1 = /^[0-9a-fA-F]{40}$/.test(String(hashes.sha1 || '')) ? String(hashes.sha1).toLowerCase() : null;
  const slug = String(p.slug || '');
  const rawName = file.filename || (slug ? slug + '-' + v.version_number + '.jar' : 'mod.jar');
  return {
    source: 'modrinth',
    projectId: String(p.id || v.project_id || ''),
    slug,
    title: String(p.title || slug || 'Мод'),
    author: Array.isArray(p.author) ? p.author.join(', ') : String(p.author || ''),
    iconUrl: p.icon_url || null,
    pageUrl: slug ? MODRINTH_PAGE + slug : '',
    versionId: String(v.id),
    versionNumber: String(v.version_number || v.name || ''),
    versionName: String(v.name || v.version_number || ''),
    versionType: String(v.version_type || ''),
    gameVersions: Array.isArray(v.game_versions) ? v.game_versions.map(String) : [],
    loaders: Array.isArray(v.loaders) ? v.loaders.map((x) => String(x).toLowerCase()) : [],
    dependencies: normalizeModrinthDependencies(v.dependencies),
    fileName: safeFileName(rawName),
    url: String(file.url),
    size: file.size == null ? null : Number(file.size),
    sha1,
    direct: false
  };
}

export async function getModrinthVersion(versionId, opts = {}) {
  const id = stripSlash(versionId);
  if (!id) throw new Error('Не указан идентификатор версии Modrinth');
  const url = modrinthBase() + '/version/' + encodeURIComponent(id);
  const hit = _mrCache.get(url);
  if (!opts.noCache && hit && Date.now() - hit.at < MODRINTH_TTL) return hit.data;
  let data;
  try {
    data = await fetchJson(url, { timeoutMs: 30000, signal: opts.signal, headers: modrinthHeaders() });
  } catch (e) {
    if (e && e.status === 404) throw new Error('Версия мода Modrinth «' + id + '» не найдена');
    throw e;
  }
  _mrCache.set(url, { at: Date.now(), data });
  return data;
}

export async function getModrinthProject(key, opts = {}) {
  const k = stripSlash(key);
  if (!k) throw new Error('Не указан мод Modrinth');
  const url = modrinthBase() + '/project/' + encodeURIComponent(k);
  const cacheKey = url;
  const hit = _mrCache.get(cacheKey);
  if (!opts.noCache && hit && Date.now() - hit.at < MODRINTH_TTL) return hit.data;
  const data = await fetchJson(url, { timeoutMs: 30000, signal: opts.signal, headers: modrinthHeaders() });
  if (data && data.id) _mrCache.set(cacheKey, { at: Date.now(), data });
  return data;
}

export async function resolveModrinth(opts = {}) {
  const key = String(opts.slug || opts.projectId || '').trim();
  if (!key) throw new Error('Не указан мод Modrinth');
  const mcVersion = String(opts.mcVersion == null ? '' : opts.mcVersion).trim();
  if (!mcVersion) throw new Error('Не выбрана версия Minecraft для мода');
  const loader = normalizeLoader(opts.loader);
  if (loader === 'vanilla') throw new Error('Моды можно устанавливать только в сборки с загрузчиком');
  let project;
  let versions;
  try {
    [project, versions] = await Promise.all([
      getModrinthProject(key, opts),
      fetchJson(modrinthBase() + '/project/' + encodeURIComponent(key) + '/version', {
        timeoutMs: 30000,
        signal: opts.signal,
        headers: modrinthHeaders()
      })
    ]);
  } catch (e) {
    if (e && e.status === 404) throw new Error('Мод «' + key + '» не найден на Modrinth');
    throw e;
  }
  if (!project || !project.id) throw new Error('Modrinth вернул некорректные данные мода «' + key + '»');
  const list = Array.isArray(versions) ? versions : [];
  let picked = null;
  if (opts.versionId) {
    const exact = list.find((v) => v && v.id === opts.versionId) || null;
    if (exact && (!opts.requireCompatible || isModrinthVersionCompatible(exact, mcVersion, loader))) picked = exact;
  }
  if (!picked) {
    picked = pickModrinthVersion(list, {
      mcVersion,
      loader,
      versionId: opts.versionId && !opts.requireCompatible ? opts.versionId : null,
      preferFileNames: opts.preferFileNames
    });
  }
  if (!picked) {
    throw new Error('Нет подходящей версии мода «' + (project.title || key) + '» для Minecraft ' + mcVersion + (loader ? ' (' + loader + ')' : ''));
  }
  return normalizeModrinthVersion(picked, project);
}

// ---------------------------------------------------------------------------
// CurseForge
// ---------------------------------------------------------------------------

export function cfCdnUrl(fileId, fileName) {
  const id = Number(fileId);
  if (!Number.isFinite(id) || id <= 0) throw new Error('Некорректный идентификатор файла CurseForge');
  return 'https://edge.forgecdn.net/files/' + Math.floor(id / 1000) + '/' + (id % 1000) + '/' + encodeURIComponent(String(fileName || 'mod.jar'));
}

export function cfError(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

export function requireCurseForgeKey(apiKey) {
  const k = String(apiKey == null ? '' : apiKey).trim();
  if (!k) {
    throw cfError(
      'CF_KEY_REQUIRED',
      'Для CurseForge нужен API-ключ. Добавьте его в Настройках → «Доступ к CurseForge» (получить ключ: console.curseforge.com).'
    );
  }
  return k;
}

async function cfFetch(pathname, apiKey, opts = {}) {
  try {
    return await fetchJson(curseforgeBase() + pathname, {
      timeoutMs: opts.timeoutMs || 30000,
      signal: opts.signal,
      headers: { 'x-api-key': apiKey, accept: 'application/json' }
    });
  } catch (e) {
    if (e && (e.status === 401 || e.status === 403)) {
      throw cfError('CF_AUTH', 'CurseForge отклонил API-ключ. Проверьте ключ в Настройках → «Доступ к CurseForge».');
    }
    throw e;
  }
}

export function normalizeCurseForgeMod(m) {
  const mod = m || {};
  const authors = Array.isArray(mod.authors) ? mod.authors : [];
  const categories = Array.isArray(mod.categories) ? mod.categories : [];
  const slug = String(mod.slug || '');
  const logo = mod.logo || null;
  return {
    source: 'curseforge',
    id: String(mod.id == null ? '' : mod.id),
    projectId: String(mod.id == null ? '' : mod.id),
    slug,
    title: String(mod.name || slug || 'Мод'),
    description: String(mod.summary || ''),
    author: authors.length ? authors.map((a) => a && a.name).filter(Boolean).join(', ') : '',
    iconUrl: (logo && (logo.thumbnailUrl || logo.url)) || null,
    downloads: Number(mod.downloadCount || 0),
    follows: Number(mod.thumbsUpCount || 0),
    categories: categories.map((c) => (c && (c.name || c.slug)) || '').filter(Boolean).slice(0, 12),
    pageUrl: (mod.links && mod.links.websiteUrl) || (slug ? CURSEFORGE_PAGE + slug : ''),
    allowModDistribution: mod.allowModDistribution !== false
  };
}

export function cfSearchQuery(opts = {}) {
  const params = new URLSearchParams();
  const limit = Math.max(1, Math.min(50, Number(opts.limit) || 20));
  const offset = Math.max(0, Number(opts.offset) || 0);
  const q = String(opts.query == null ? '' : opts.query).trim().slice(0, 100);
  const loader = normalizeLoader(opts.loader);
  const mc = String(opts.mcVersion == null ? '' : opts.mcVersion).trim();
  params.set('gameId', String(CF_GAME_ID));
  params.set('classId', String(CF_CLASS_MODS));
  if (mc) params.set('gameVersion', mc);
  if (loader && CF_LOADER_TYPES[loader]) params.set('modLoaderType', String(CF_LOADER_TYPES[loader]));
  if (q) params.set('searchFilter', q);
  params.set('sortField', q ? '2' : '6');
  params.set('sortOrder', 'desc');
  params.set('index', String(offset));
  params.set('pageSize', String(limit));
  return params;
}

export async function searchCurseForge(opts = {}) {
  const key = requireCurseForgeKey(opts.apiKey);
  const params = cfSearchQuery(opts);
  const data = await cfFetch('/mods/search?' + params.toString(), key, opts);
  const list = Array.isArray(data && data.data) ? data.data : [];
  const total = (data && data.pagination && Number(data.pagination.totalCount)) || list.length;
  return { source: 'curseforge', total, hits: list.map(normalizeCurseForgeMod) };
}

export function cfFileCompatible(file, mcVersion, loader) {
  if (!file || !file.fileName) return false;
  const gvs = Array.isArray(file.gameVersions) ? file.gameVersions.map(String) : [];
  const mc = String(mcVersion || '').trim();
  if (mc && !gvs.includes(mc)) return false;
  const ld = normalizeLoader(loader);
  if (!ld || ld === 'vanilla') return true;
  const want = CF_LOADER_LABELS[ld] || [ld];
  // Если в gameVersions вообще нет меток загрузчика — не отбрасываем файл.
  const labels = gvs.filter((g) => CF_LOADER_LABEL_RE.test(g));
  if (!labels.length) return true;
  return labels.some((g) => want.includes(g.toLowerCase()));
}

export function pickCfSha1(hashes) {
  if (!Array.isArray(hashes)) return null;
  const hit = hashes.find((h) => h && Number(h.algo) === CF_HASH_ALGO_SHA1 && /^[0-9a-fA-F]{40}$/.test(String(h.value || '')));
  return hit ? String(hit.value).toLowerCase() : null;
}

export function cfFileDate(file) {
  const t = Date.parse((file && file.fileDate) || '');
  return Number.isFinite(t) ? t : 0;
}

export function pickCurseForgeFile(files, opts = {}) {
  const list = (Array.isArray(files) ? files : []).filter((f) => cfFileCompatible(f, opts.mcVersion, opts.loader));
  if (opts.fileId != null) {
    const byId = list.find((f) => String(f.id) === String(opts.fileId));
    if (byId) return byId;
  }
  if (!list.length) return null;
  list.sort((a, b) => {
    const ra = Number(a.releaseType) === 1 ? 1 : 0;
    const rb = Number(b.releaseType) === 1 ? 1 : 0;
    if (ra !== rb) return rb - ra;
    const da = cfFileDate(a);
    const db = cfFileDate(b);
    if (da !== db) return db - da;
    return Number(b.id || 0) - Number(a.id || 0);
  });
  return list[0];
}

export function normalizeCurseForgeFile(file, project, urlOverride) {
  if (!file || !file.fileName) throw new Error('Некорректные данные файла CurseForge');
  const p = project || {};
  const slug = String(p.slug || '');
  const url = urlOverride || file.downloadUrl || cfCdnUrl(file.id, file.fileName);
  return {
    source: 'curseforge',
    projectId: String(p.id || p.projectId || file.modId || ''),
    slug,
    title: String(p.title || p.name || slug || 'Мод'),
    author: String(p.author || ''),
    iconUrl: p.iconUrl || null,
    pageUrl: p.pageUrl || (slug ? CURSEFORGE_PAGE + slug : ''),
    versionId: String(file.id),
    versionNumber: String(file.displayName || file.fileName || ''),
    versionName: String(file.displayName || file.fileName || ''),
    fileName: safeFileName(file.fileName),
    url: String(url),
    size: file.fileLength == null ? null : Number(file.fileLength),
    sha1: pickCfSha1(file.hashes),
    direct: false
  };
}

// Уже проверенный прямой файл (например, мод из готовой сборки или курируемый
// список): скачивается с CDN без обращения к API и без ключа.
export function directModFile(entry) {
  if (!entry || !entry.url || !entry.fileName) return null;
  const source = entry.source === 'curseforge' ? 'curseforge' : (entry.source === 'modrinth' ? 'modrinth' : 'curseforge');
  const slug = String(entry.slug || '');
  const sha1 = /^[0-9a-fA-F]{40}$/.test(String(entry.sha1 || '')) ? String(entry.sha1).toLowerCase() : null;
  return {
    source,
    projectId: String(entry.projectId == null ? '' : entry.projectId),
    slug,
    title: String(entry.title || entry.name || slug || 'Мод'),
    author: String(entry.author || ''),
    iconUrl: entry.iconUrl || null,
    pageUrl: entry.pageUrl || (source === 'curseforge' ? (slug ? CURSEFORGE_PAGE + slug : '') : (slug ? MODRINTH_PAGE + slug : '')),
    versionId: String(entry.versionId || entry.fileId || ''),
    versionNumber: String(entry.versionNumber || entry.displayName || ''),
    versionName: String(entry.versionNumber || entry.displayName || ''),
    fileName: safeFileName(entry.fileName),
    url: String(entry.url),
    size: entry.size == null ? null : Number(entry.size),
    sha1,
    direct: true
  };
}

export async function resolveCurseForge(opts = {}) {
  const mcVersion = String(opts.mcVersion == null ? '' : opts.mcVersion).trim();
  const loader = normalizeLoader(opts.loader);
  if (!mcVersion) throw new Error('Не выбрана версия Minecraft для мода');
  if (!loader || loader === 'vanilla') throw new Error('Моды можно устанавливать только в сборки с загрузчиком');
  const direct = directModFile(opts);
  if (direct) return direct;
  const key = requireCurseForgeKey(opts.apiKey);

  let project = null;
  if (opts.projectId) {
    project = {
      id: String(opts.projectId),
      slug: String(opts.slug || ''),
      title: String(opts.title || opts.name || opts.slug || 'Мод'),
      iconUrl: opts.iconUrl || null,
      author: String(opts.author || ''),
      pageUrl: opts.pageUrl || (opts.slug ? CURSEFORGE_PAGE + opts.slug : '')
    };
  } else {
    const slug = String(opts.slug || '').trim();
    if (!slug) throw new Error('Не указан мод CurseForge');
    const qs = new URLSearchParams({ gameId: String(CF_GAME_ID), classId: String(CF_CLASS_MODS), slug, pageSize: '10' });
    const found = await cfFetch('/mods/search?' + qs.toString(), key, opts);
    const list = Array.isArray(found && found.data) ? found.data : [];
    const m = list.find((x) => String((x && x.slug) || '').toLowerCase() === slug.toLowerCase()) || list[0];
    if (!m) throw new Error('Мод «' + slug + '» не найден на CurseForge');
    project = normalizeCurseForgeMod(m);
  }

  let chosen = null;
  if (opts.fileId != null) {
    try {
      const single = await cfFetch('/mods/' + encodeURIComponent(project.id) + '/files/' + encodeURIComponent(opts.fileId), key, opts);
      chosen = single && single.data ? single.data : null;
    } catch (e) {
      if (!(e && e.status === 404)) throw e;
    }
    if (!chosen) throw new Error('Файл CurseForge #' + opts.fileId + ' не найден у мода «' + (project.title || project.slug) + '»');
  } else {
    let files = [];
    try {
      const qs = new URLSearchParams({ pageSize: '50', gameVersion: mcVersion });
      const data = await cfFetch('/mods/' + encodeURIComponent(project.id) + '/files?' + qs.toString(), key, opts);
      files = Array.isArray(data && data.data) ? data.data : [];
    } catch (e) {
      if (e && e.code === 'CF_AUTH') throw e;
    }
    let picked = pickCurseForgeFile(files, { mcVersion, loader });
    if (!picked) {
      // Повтор без серверного фильтра версии — на случай особенностей API.
      try {
        const qs = new URLSearchParams({ pageSize: '50' });
        const data = await cfFetch('/mods/' + encodeURIComponent(project.id) + '/files?' + qs.toString(), key, opts);
        files = Array.isArray(data && data.data) ? data.data : [];
        picked = pickCurseForgeFile(files, { mcVersion, loader });
      } catch (e) {
        if (e && e.code === 'CF_AUTH') throw e;
      }
    }
    if (!picked) {
      throw new Error('Нет подходящего файла CurseForge для «' + (project.title || project.slug) + '» под Minecraft ' + mcVersion + ' (' + loader + ')');
    }
    chosen = picked;
  }

  let url = chosen.downloadUrl ? String(chosen.downloadUrl) : '';
  if (!/^https?:\/\//i.test(url)) {
    try {
      const dl = await cfFetch('/mods/' + encodeURIComponent(project.id) + '/files/' + encodeURIComponent(chosen.id) + '/download-url', key, opts);
      if (dl && typeof dl.data === 'string' && /^https?:\/\//i.test(dl.data)) url = dl.data;
    } catch (e) {
      if (e && e.code === 'CF_AUTH') throw e;
    }
  }
  if (!url) url = cfCdnUrl(chosen.id, chosen.fileName);
  return normalizeCurseForgeFile(chosen, project, url);
}

// ---------------------------------------------------------------------------
// Единая точка входа для установки: описание мода -> конкретный файл.
// ---------------------------------------------------------------------------
export async function resolveModEntry(entry, opts = {}) {
  if (!entry || typeof entry !== 'object') throw new Error('Некорректное описание мода');
  const source = entry.source === 'curseforge' ? 'curseforge' : 'modrinth';
  const direct = directModFile(entry);
  if (direct) return direct;
  const mcVersion = String(opts.mcVersion == null ? entry.mcVersion || '' : opts.mcVersion).trim();
  const loader = normalizeLoader(opts.loader == null ? entry.loader : opts.loader);
  if (source === 'curseforge') {
    return resolveCurseForge(Object.assign({}, entry, { mcVersion, loader, apiKey: opts.apiKey, signal: opts.signal }));
  }
  return resolveModrinth({
    slug: entry.slug,
    projectId: entry.projectId,
    versionId: entry.versionId,
    mcVersion,
    loader,
    preferFileNames: opts.preferFileNames,
    requireCompatible: opts.requireCompatible,
    signal: opts.signal
  });
}

export async function searchMods(opts = {}) {
  const source = String(opts.source || 'modrinth').toLowerCase() === 'curseforge' ? 'curseforge' : 'modrinth';
  if (source === 'curseforge') return searchCurseForge(opts);
  return searchModrinth(opts);
}
