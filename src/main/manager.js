import fs from 'node:fs';
import path from 'node:path';
import { createPaths } from './core/paths.js';
import { ensureDir, readJsonSync, writeJsonSync, randomToken, sanitizeId, offlineUuid, isAbortError, clamp } from './core/util.js';
import { listVersions as fetchVersions, listLoaders as fetchLoaders } from './core/meta.js';
import { detectJava as detectJavaImpl, invalidateJavaCache } from './core/java.js';
import { installInstance, killTree } from './core/installer.js';
import { launchInstance as launchGame } from './core/launch.js';
import { installMods } from './core/modinstaller.js';
import { searchMods as searchModsImpl } from './core/mods.js';
import { getPreset, PRESET_CATEGORIES } from '../shared/presets.js';
import { MOD_DEPS_REVISION, extraRequiredDepsFor, findModConflicts } from '../shared/mod-deps.js';

export const EARLY_EXIT_WINDOW_MS = 3200;

export const DEFAULT_SETTINGS = {
  ramMb: 4096,
  javaPath: '',
  autoDownloadJava: true,
  jvmArgs: '',
  fullscreen: false,
  windowWidth: 1280,
  windowHeight: 720,
  closeOnPlay: false,
  curseforgeApiKey: ''
};

export const LOADER_COLORS = {
  vanilla: '#34d399',
  fabric: '#e8c39e',
  quilt: '#a78bfa',
  forge: '#f59e0b',
  neoforge: '#f97316'
};

const LOADER_TITLES = {
  vanilla: 'Vanilla',
  fabric: 'Fabric',
  quilt: 'Quilt',
  forge: 'Forge',
  neoforge: 'NeoForge'
};

export function loaderTitle(loader) {
  return LOADER_TITLES[loader] || 'Vanilla';
}

export function loaderLabel(mcVersion, loader, loaderVersion) {
  if (!loaderVersion) return '';
  const v = String(loaderVersion);
  const mc = String(mcVersion || '');
  if ((loader === 'forge' || loader === 'neoforge') && mc && v.indexOf(mc + '-') === 0) {
    return v.slice(mc.length + 1);
  }
  return v;
}

function normalizeModSource(v) {
  return String(v || '').toLowerCase() === 'curseforge' ? 'curseforge' : 'modrinth';
}

function normalizeModEntries(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue;
    const e = { source: normalizeModSource(m.source), slug: String(m.slug || '').slice(0, 100) };
    if (m.title || m.name) e.title = String(m.title || m.name).slice(0, 120);
    if (m.projectId) e.projectId = String(m.projectId).slice(0, 40);
    if (m.fileId != null) e.fileId = String(m.fileId).slice(0, 40);
    if (m.fileName) e.fileName = String(m.fileName).slice(0, 180);
    if (m.url) e.url = String(m.url).slice(0, 600);
    if (m.size != null && Number.isFinite(Number(m.size))) e.size = Number(m.size);
    if (m.sha1) e.sha1 = String(m.sha1).slice(0, 64);
    if (m.versionId) e.versionId = String(m.versionId).slice(0, 40);
    if (m.iconUrl) e.iconUrl = String(m.iconUrl).slice(0, 600);
    if (m.author) e.author = String(m.author).slice(0, 120);
    if (m.dep === true) e.dep = true;
    if (m.dependencyOf) e.dependencyOf = String(m.dependencyOf).slice(0, 160);
    out.push(e);
  }
  return out.slice(0, 300);
}

function normalizeModWarnings(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((w) => w && typeof w === 'object')
    .slice(0, 60)
    .map((w) => ({
      source: normalizeModSource(w.source),
      slug: String(w.slug || '').slice(0, 100),
      title: String(w.title || w.slug || 'Мод').slice(0, 120),
      error: String(w.error || '').slice(0, 400)
    }));
}

function normalizeUserMods(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue;
    const e = {
      source: normalizeModSource(m.source),
      slug: String(m.slug || '').slice(0, 100),
      title: String(m.title || m.slug || 'Мод').slice(0, 120),
      fileName: String(m.fileName || '').slice(0, 180),
      installedAt: Number(m.installedAt) || Date.now()
    };
    if (m.projectId) e.projectId = String(m.projectId).slice(0, 40);
    if (m.versionId) e.versionId = String(m.versionId).slice(0, 40);
    out.push(e);
  }
  return out.slice(-400);
}

// Зависимости, скачанные автоматически (для модов сборки или добавленных вручную).
// Храним отдельно от userMods, чтобы «Добавлены вами» показывало только выбранные моды.
function normalizeDepMods(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue;
    const e = {
      source: normalizeModSource(m.source),
      slug: String(m.slug || '').slice(0, 100),
      title: String(m.title || m.slug || 'Зависимость').slice(0, 120),
      fileName: String(m.fileName || '').slice(0, 180),
      dep: true,
      installedAt: Number(m.installedAt) || Date.now()
    };
    if (m.projectId) e.projectId = String(m.projectId).slice(0, 40);
    if (m.versionId) e.versionId = String(m.versionId).slice(0, 40);
    if (m.dependencyOf) e.dependencyOf = String(m.dependencyOf).slice(0, 160);
    out.push(e);
  }
  return out.slice(-400);
}

function normalizeDisabledMods(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue;
    out.push({
      source: normalizeModSource(m.source),
      slug: String(m.slug || '').slice(0, 100),
      projectId: m.projectId ? String(m.projectId).slice(0, 40) : '',
      title: String(m.title || m.slug || 'Мод').slice(0, 120),
      fileName: String(m.fileName || '').slice(0, 180),
      reason: String(m.reason || '').slice(0, 300),
      disabledAt: Number(m.disabledAt) || Date.now()
    });
  }
  return out.slice(-50);
}

function listJarNames(dir) {
  try { return fs.readdirSync(dir).filter((n) => /\.jar$/i.test(n)); } catch { return []; }
}

// Сообщение о падении игры в первые секунды: ищем в логе самую содержательную строку.
export function earlyExitMessage(logs, code) {
  const lines = (Array.isArray(logs) ? logs : []).map((l) => String(l == null ? '' : l).replace(/\x1b\[[0-9;]*m/g, '').trim()).filter(Boolean);
  const strong = /(ResolutionException|UnsupportedClassVersionError|NoClassDefFoundError|ClassNotFoundException|Missing or unsupported mandatory dependencies|requires .* mod|requires .*mod|depends on|HARD_DEP|Mod .* requires|FATAL|Exception|Error|Caused by|Could not|Failed to|Unable to|Incompatible|не найден|не удалось)/i;
  let reason = '';
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (/^\s*at\s+/.test(line)) continue;
    if (strong.test(line)) { reason = line; break; }
  }
  if (!reason) reason = lines.length ? lines[lines.length - 1] : '';
  if (reason.length > 300) reason = reason.slice(0, 297) + '…';
  let hint = '';
  if (/UnsupportedClassVersionError|class file version/i.test(reason)) {
    hint = ' Моды требуют более новую Java — проверьте настройки Java.';
  } else if (/Missing or unsupported mandatory dependencies|requires|depends|HARD_DEP|ResolutionException/i.test(reason)) {
    hint = ' Похоже, не хватает зависимостей модов.';
  }
  return 'Игра завершилась сразу после запуска (код ' + (code == null ? '?' : code) + ')' + (reason ? ': ' + reason : '.') + hint;
}

// NeoForge при несовместимости модов не завершает процесс: после FATAL в
// pre-loading он остаётся висеть на экране загрузки и сыпет «Cowardly refusing
// to send event ... to a broken mod state». Раньше это выглядело как «сборка
// не работает» без объяснения. Возвращаем текст ошибки, если в логе уже есть
// признаки сломанного состояния, иначе пустую строку.
export function brokenGameMessage(logs) {
  const raw = (Array.isArray(logs) ? logs : []).map((l) => String(l == null ? '' : l).replace(/\x1b\[[0-9;]*m/g, ''));
  const lines = raw.map((l) => l.trim()).filter(Boolean);
  const clean = (s) => s.replace(/^(?:\[[^\]]*\][\s:]*)+/, '').trim();
  const idx = lines.findIndex((l) => /Incompatibilities between mods/i.test(l));
  if (idx >= 0) {
    const detail = [lines[idx], lines[idx + 1] || '', lines[idx + 2] || ''].map(clean).join(' ').replace(/\s+/g, ' ').trim();
    const m = /Mod ['"]?([^'"]+?)['"]? is incompatible with ['"]?([^'"]+?)['"]?(?:,|\.|$)/i.exec(detail);
    const human = m ? 'мод «' + m[1] + '» несовместим с «' + m[2] + '»' : 'конфликт модов';
    return 'Игра зависла при загрузке: ' + human + '. Запуск остановлен, подробности в логе игры.';
  }
  const pre = lines.find((l) => /Error during pre-loading phase/i.test(l));
  if (pre) {
    const detail = clean(pre).replace(/^Error during pre-loading phase:\s*/i, '').trim();
    return 'Игра не смогла загрузить моды' + (detail ? ': ' + detail : '') + '. Запуск остановлен, подробности в логе игры.';
  }
  let refused = 0;
  for (const l of raw) if (/Cowardly refusing to send event/i.test(l)) refused++;
  if (refused >= 5) {
    return 'Игра зависла при загрузке модов (сломанное состояние мода). Запуск остановлен, подробности в логе игры.';
  }
  return '';
}

function cloneTask(task) {
  return Object.assign({}, task, { progress: Object.assign({}, task.progress) });
}

export class Manager {
  constructor(opts = {}) {
    this.dataDir = opts.dataDir;
    this.appVersion = opts.appVersion || '1.0.0';
    this.platform = opts.platform || process.platform;
    this.emit = typeof opts.emit === 'function' ? opts.emit : () => {};
    this.hooks = opts.hooks || {};
    this.shell = opts.shell || null;
    this.paths = createPaths(this.dataDir);
    this.ctx = { paths: this.paths, settings: Object.assign({}, DEFAULT_SETTINGS) };
    this.settings = this.ctx.settings;
    this.accounts = [];
    this.selectedAccountId = null;
    this.instances = new Map();
    this.tasks = new Map();
    this.running = null;
    this.latest = null;
    this._gameChild = null;
    this._gameDone = null;
    this._gameExitSeen = false;
    this._logs = new Map();
    this._logStream = null;
    this._emitTimer = null;
    this._disposed = false;
  }

  async init() {
    ensureDir(this.dataDir);
    const dirs = [
      this.paths.versions, this.paths.libraries, this.paths.assets, this.paths.assetIndexes,
      this.paths.assetObjects, this.paths.assetVirtual, this.paths.logConfigs, this.paths.instances,
      this.paths.runtime, this.paths.cache, this.paths.installers, this.paths.meta, this.paths.logs
    ];
    for (const d of dirs) {
      try { ensureDir(d); } catch {}
    }

    const rawSettings = readJsonSync(this.paths.settings, {}) || {};
    const base = Object.assign({}, DEFAULT_SETTINGS);
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
      if (rawSettings[k] !== undefined) base[k] = rawSettings[k];
    }
    this.settings = this.sanitizeSettings(base, DEFAULT_SETTINGS);
    this.ctx.settings = this.settings;

    const acc = readJsonSync(this.paths.accounts, {}) || {};
    this.accounts = Array.isArray(acc.accounts) ? acc.accounts.filter((a) => a && a.id && a.name) : [];
    for (const a of this.accounts) {
      if (!a.uuid) a.uuid = offlineUuid(a.name);
      if (!a.type) a.type = 'offline';
      if (!a.createdAt) a.createdAt = Date.now();
    }
    this.selectedAccountId = acc.selectedAccountId && this.accounts.some((a) => a.id === acc.selectedAccountId)
      ? acc.selectedAccountId
      : (this.accounts.length ? this.accounts[0].id : null);

    const idx = readJsonSync(this.paths.instancesIndex, {}) || {};
    const arr = Array.isArray(idx.instances) ? idx.instances : (Array.isArray(idx) ? idx : []);
    for (const raw of arr) {
      if (!raw || !raw.id || !raw.mcVersion) continue;
      const inst = this.normalizeInstance(raw);
      this.instances.set(inst.id, inst);
    }
    this._persistInstances();

    this.refreshLatest().catch(() => {});
  }

  normalizeInstance(raw) {
    const loader = LOADER_TITLES[raw.loader] ? raw.loader : 'vanilla';
    const mcVersion = String(raw.mcVersion);
    const inst = {
      id: String(raw.id),
      name: String(raw.name || this.defaultInstanceName(mcVersion, loader, raw.loaderVersion || null)),
      mcVersion,
      loader,
      loaderVersion: raw.loaderVersion == null ? null : String(raw.loaderVersion),
      versionId: raw.versionId ? String(raw.versionId) : (loader === 'vanilla' ? mcVersion : ''),
      installed: !!raw.installed,
      installing: false,
      createdAt: Number(raw.createdAt) || Date.now(),
      lastPlayed: raw.lastPlayed ? Number(raw.lastPlayed) : null,
      color: raw.color || LOADER_COLORS[loader] || LOADER_COLORS.vanilla,
      presetId: raw.presetId ? String(raw.presetId) : null,
      presetTitle: raw.presetTitle ? String(raw.presetTitle) : '',
      presetCategory: raw.presetCategory ? String(raw.presetCategory) : null,
      mods: normalizeModEntries(raw.mods),
      modsInstalled: Number.isFinite(Number(raw.modsInstalled)) ? Number(raw.modsInstalled) : null,
      modWarnings: normalizeModWarnings(raw.modWarnings),
      userMods: normalizeUserMods(raw.userMods),
      depMods: normalizeDepMods(raw.depMods),
      // Моды, отключённые лаунчером из-за несовместимости (файл в mods-disabled).
      disabledMods: normalizeDisabledMods(raw.disabledMods),
      modsSynced: raw.modsSynced === true,
      userModsSynced: raw.userModsSynced === true,
      // Версия правил зависимостей, с которой последний раз сверялась сборка.
      // null у старых сборок: один раз проверим, не появилось ли обязательных
      // зависимостей, которых нет в метаданных Modrinth (malum → lodestone).
      modDepsRevision: raw.modDepsRevision ? String(raw.modDepsRevision) : null
    };
    // Сборка в каталоге могла перейти на другой Minecraft/загрузчик (например,
    // фабрика Create с Forge 1.20.1 на NeoForge 1.21.1). Моды разных версий
    // смешивать нельзя — помечаем такую сборку устаревшей, UI предложит
    // переустановить её из каталога.
    if (inst.presetId) {
      const def = getPreset(inst.presetId);
      inst.presetOutdated = !!(def && (String(def.mcVersion) !== mcVersion || def.loader !== loader));
    } else {
      inst.presetOutdated = false;
    }
    return inst;
  }

  defaultInstanceName(mcVersion, loader, loaderVersion) {
    if (loader === 'vanilla') return 'Minecraft ' + mcVersion;
    const label = loaderLabel(mcVersion, loader, loaderVersion) || loaderVersion || '';
    const t = loader === 'neoforge' ? 'NeoForge' : loaderTitle(loader);
    return t + (label ? ' ' + label : '') + ' · ' + mcVersion;
  }

  sanitizeSettings(patch, base) {
    const out = Object.assign({}, base);
    if (!patch || typeof patch !== 'object') return out;
    if (patch.ramMb !== undefined) {
      const n = Number(patch.ramMb);
      if (Number.isFinite(n)) out.ramMb = Math.round(clamp(n, 256, 65536));
    }
    if (patch.javaPath !== undefined) out.javaPath = String(patch.javaPath || '').trim();
    if (patch.autoDownloadJava !== undefined) out.autoDownloadJava = !!patch.autoDownloadJava;
    if (patch.jvmArgs !== undefined) out.jvmArgs = String(patch.jvmArgs || '').slice(0, 2000);
    if (patch.fullscreen !== undefined) out.fullscreen = !!patch.fullscreen;
    if (patch.windowWidth !== undefined) {
      const n = Number(patch.windowWidth);
      if (Number.isFinite(n)) out.windowWidth = Math.round(clamp(n, 320, 7680));
    }
    if (patch.windowHeight !== undefined) {
      const n = Number(patch.windowHeight);
      if (Number.isFinite(n)) out.windowHeight = Math.round(clamp(n, 240, 4320));
    }
    if (patch.closeOnPlay !== undefined) out.closeOnPlay = !!patch.closeOnPlay;
    if (patch.curseforgeApiKey !== undefined) out.curseforgeApiKey = String(patch.curseforgeApiKey || '').trim().slice(0, 200);
    return out;
  }

  _persistSettings() {
    try { writeJsonSync(this.paths.settings, this.settings); } catch {}
  }

  // Ключ CurseForge: из настроек или из переменной окружения CURSEFORGE_API_KEY.
  getCurseforgeKey() {
    const fromSettings = String(this.settings.curseforgeApiKey || '').trim();
    if (fromSettings) return fromSettings;
    return String(process.env.CURSEFORGE_API_KEY || '').trim();
  }

  _persistAccounts() {
    try {
      writeJsonSync(this.paths.accounts, { accounts: this.accounts, selectedAccountId: this.selectedAccountId });
    } catch {}
  }

  _persistInstances() {
    try {
      const list = [...this.instances.values()].map((i) => Object.assign({}, i, { installing: false }));
      writeJsonSync(this.paths.instancesIndex, { instances: list });
    } catch {}
  }

  getLatest() {
    return this.latest ? Object.assign({}, this.latest) : null;
  }

  getState() {
    return {
      ready: true,
      appVersion: this.appVersion,
      dataDir: this.dataDir,
      platform: this.platform,
      settings: Object.assign({}, this.settings),
      accounts: this.accounts.map((a) => Object.assign({}, a)),
      selectedAccountId: this.selectedAccountId,
      instances: [...this.instances.values()].map((i) => Object.assign({}, i)),
      tasks: this.listTasks(),
      running: this.running ? Object.assign({}, this.running) : null,
      latest: this.getLatest(),
      integrations: {
        curseforge: {
          configured: !!this.getCurseforgeKey(),
          keyFromEnv: !String(this.settings.curseforgeApiKey || '').trim() && !!String(process.env.CURSEFORGE_API_KEY || '').trim()
        }
      }
    };
  }

  emitState() {
    if (this._disposed && !this._gameChild) return;
    this.emit({ type: 'state', state: this.getState() });
  }

  emitStateSoon() {
    if (this._emitTimer) return;
    this._emitTimer = setTimeout(() => {
      this._emitTimer = null;
      this.emitState();
    }, 90);
    if (this._emitTimer && typeof this._emitTimer.unref === 'function') this._emitTimer.unref();
  }

  emitToast(level, message) {
    this.emit({ type: 'toast', level, message });
  }

  async refreshLatest() {
    try {
      const data = await fetchVersions(this.ctx, false);
      if (data && data.latest) {
        const latest = { release: data.latest.release || '', snapshot: data.latest.snapshot || '' };
        if (!this.latest || this.latest.release !== latest.release || this.latest.snapshot !== latest.snapshot) {
          this.latest = latest;
          this.emitState();
        }
      }
    } catch {}
  }

  async listVersions(force) {
    const data = await fetchVersions(this.ctx, !!force);
    if (data && data.latest) {
      const latest = { release: data.latest.release || '', snapshot: data.latest.snapshot || '' };
      if (!this.latest || this.latest.release !== latest.release || this.latest.snapshot !== latest.snapshot) {
        this.latest = latest;
        this.emitState();
      }
    }
    return {
      latest: data.latest || {},
      versions: (data.versions || []).map((v) => ({ id: v.id, type: v.type, releaseTime: v.releaseTime, url: v.url }))
    };
  }

  async listLoaders(mcVersion) {
    if (!mcVersion) throw new Error('Не выбрана версия Minecraft');
    return fetchLoaders(this.ctx, String(mcVersion));
  }

  listTasks() {
    const arr = [...this.tasks.values()].map((e) => cloneTask(e.task));
    arr.sort((a, b) => {
      const ra = a.status === 'running' ? 0 : 1;
      const rb = b.status === 'running' ? 0 : 1;
      if (ra !== rb) return ra - rb;
      return a.startedAt - b.startedAt;
    });
    return arr;
  }

  _trimTasks() {
    const finished = [...this.tasks.values()].filter((e) => e.task.status !== 'running');
    if (finished.length <= 8) return;
    finished.sort((a, b) => (a.task.finishedAt || 0) - (b.task.finishedAt || 0));
    for (const e of finished.slice(0, finished.length - 8)) this.tasks.delete(e.task.id);
  }

  _createTask(fields) {
    const task = {
      id: 'task-' + randomToken(12),
      kind: fields.kind || 'install',
      title: fields.title || 'Задача',
      subtitle: fields.subtitle || '',
      instanceId: fields.instanceId || null,
      status: 'running',
      stage: fields.stage || 'Подготовка',
      progress: { current: 0, total: 100, bytes: 0, totalBytes: 0 },
      startedAt: Date.now()
    };
    const entry = { task, controller: new AbortController(), promise: null };
    this.tasks.set(task.id, entry);
    this._trimTasks();
    return entry;
  }

  _finishTask(entry, status, opts) {
    if (!entry || !entry.task) return;
    const task = entry.task;
    if (task.status !== 'running') return;
    task.status = status;
    const o = opts || {};
    if (o.stage) task.stage = o.stage;
    if (o.error !== undefined) task.error = o.error;
    if (status === 'done') {
      task.progress.current = 100;
      if (!o.stage) task.stage = 'Готово';
      task.progress.bytes = 0;
      task.progress.totalBytes = 0;
    }
    task.finishedAt = Date.now();
    this._trimTasks();
  }

  _createReporter(task) {
    let from = 0;
    let to = 100;
    const self = this;
    return {
      phase(label, a, b) {
        let fa = Number.isFinite(Number(a)) ? Number(a) : 0;
        let fb = Number.isFinite(Number(b)) ? Number(b) : 100;
        fa = clamp(fa, 0, 100);
        fb = clamp(fb, fa, 100);
        task.stage = String(label || '');
        task.progress.current = Math.max(task.progress.current, fa);
        task.progress.bytes = 0;
        task.progress.totalBytes = 0;
        from = fa;
        to = fb;
        self.emitStateSoon();
      },
      set(frac, bytes, totalBytes) {
        const f = clamp(Number(frac) || 0, 0, 1);
        const val = from + (to - from) * f;
        task.progress.current = Math.max(task.progress.current, clamp(val, 0, 100));
        if (bytes != null) task.progress.bytes = Math.max(0, Math.round(Number(bytes) || 0));
        if (totalBytes != null) task.progress.totalBytes = Math.max(0, Math.round(Number(totalBytes) || 0));
        self.emitStateSoon();
      }
    };
  }

  cancelTask(taskId) {
    const entry = this.tasks.get(taskId);
    if (!entry) throw new Error('Задача не найдена');
    if (entry.task.status !== 'running') return;
    try { entry.controller.abort(); } catch {}
  }

  async _runInstall(instance, entry) {
    const task = entry.task;
    const reporter = this._createReporter(task);
    const signal = entry.controller.signal;
    instance.installing = true;
    this.emitState();
    const plannedMods = Array.isArray(instance.mods) ? instance.mods : [];
    try {
      const res = await installInstance(this.ctx, instance, reporter, signal, plannedMods.length ? [0, 82] : [0, 100]);
      instance.versionId = (res && res.versionId) || instance.versionId;
      let modRes = null;
      if (plannedMods.length) {
        modRes = await installMods(this.ctx, instance, reporter, signal, [82, 100], plannedMods, {
          tolerate: true,
          apiKey: this.getCurseforgeKey(),
          existingMods: (instance.mods || []).concat(instance.userMods || [], instance.depMods || [])
        });
        // Корни — это записи instance.mods; всё, что доустановлено сверх плана
        // (зависимости, не попавшие в список сборки), сохраняем в depMods.
        const rootByIdx = new Map(modRes.installed.filter((x) => x.root).map((x) => [x.rootIndex, x]));
        const mergedMods = plannedMods.map((m, i) => {
          const r = rootByIdx.get(i);
          if (!r) return m;
          return Object.assign({}, m, {
            source: r.source || m.source,
            projectId: r.projectId || m.projectId || '',
            versionId: r.versionId || m.versionId || '',
            fileName: r.fileName,
            size: r.size == null ? m.size : r.size,
            sha1: r.sha1 || m.sha1,
            title: m.title || m.name || r.title
          });
        });
        instance.mods = normalizeModEntries(mergedMods);
        const depInstalled = modRes.installed.filter((x) => !x.root);
        instance.depMods = normalizeDepMods((instance.depMods || []).concat(depInstalled.map((r) => ({
          source: r.source,
          projectId: r.projectId,
          slug: r.slug,
          title: r.title,
          fileName: r.fileName,
          versionId: r.versionId,
          dependencyOf: r.dependencyOf,
          installedAt: Date.now()
        }))));
        instance.modsInstalled = modRes.installed.filter((x) => x.root).length;
        instance.modWarnings = normalizeModWarnings(modRes.failed.concat((modRes.warnings || []).map((w) => ({
          source: w.source,
          slug: w.projectId || '',
          title: 'Зависимость ' + (w.projectId || ''),
          error: w.message || ''
        }))));
        instance.modsSynced = modRes.failed.length === 0;
      } else {
        instance.modsInstalled = 0;
        instance.modWarnings = [];
        instance.modsSynced = true;
      }
      if (!(instance.userMods || []).length) instance.userModsSynced = true;
      if (instance.modsSynced) instance.modDepsRevision = MOD_DEPS_REVISION;
      instance.installed = true;
      instance.installing = false;
      this._finishTask(entry, 'done', { stage: 'Установлено' });
      this._persistInstances();
      this.emitState();
      if (modRes && modRes.failed && modRes.failed.length) {
        const wanted = Math.max(modRes.totalWithDependencies || 0, modRes.installedCount + modRes.failed.length);
        this.emitToast('info', 'Сборка «' + instance.name + '» готова, но не скачано модов: ' + modRes.failed.length + ' из ' + wanted + '. Подробности — в карточке сборки.');
      } else if (modRes && modRes.installedCount) {
        const depNote = modRes.dependenciesCount ? ' (включая зависимостей: ' + modRes.dependenciesCount + ')' : '';
        this.emitToast('success', 'Сборка «' + instance.name + '» готова к запуску · модов: ' + modRes.installedCount + depNote);
      } else if (plannedMods.length) {
        this.emitToast('success', 'Сборка «' + instance.name + '» готова к запуску · модов: ' + plannedMods.length);
      } else {
        this.emitToast('success', 'Сборка «' + instance.name + '» готова к запуску');
      }
    } catch (e) {
      const aborted = !!signal.aborted || isAbortError(e);
      instance.installing = false;
      if (aborted) {
        this._finishTask(entry, 'cancelled', { stage: 'Отменено' });
      } else {
        const message = (e && e.message) || String(e);
        this._finishTask(entry, 'error', { stage: 'Ошибка', error: message });
        this.emitToast('error', 'Ошибка установки: ' + message);
      }
      this._persistInstances();
      this.emitState();
    }
  }

  createInstance(opts = {}) {
    let preset = null;
    if (opts.presetId) {
      preset = getPreset(opts.presetId);
      if (!preset) throw new Error('Готовая сборка не найдена');
    }
    const rawMc = preset ? preset.mcVersion : opts.mcVersion;
    const mcVersion = String(rawMc == null ? '' : rawMc).trim();
    if (!mcVersion) throw new Error('Не выбрана версия Minecraft');
    let loader = String((preset ? preset.loader : opts.loader) || 'vanilla').toLowerCase();
    if (!LOADER_TITLES[loader]) loader = 'vanilla';
    let loaderVersion = preset
      ? (preset.loaderVersion ? String(preset.loaderVersion) : null)
      : (opts.loaderVersion == null ? null : String(opts.loaderVersion).trim());
    if (loader === 'vanilla') {
      loaderVersion = null;
    } else if (!loaderVersion) {
      throw new Error('Не выбрана версия загрузчика');
    }

    let name = String(opts.name == null ? '' : opts.name).trim().slice(0, 64);
    const autoName = !name;
    if (!name) name = preset ? preset.title : this.defaultInstanceName(mcVersion, loader, loaderVersion);
    const used = new Set([...this.instances.values()].map((i) => i.name.toLowerCase()));
    if (autoName && used.has(name.toLowerCase())) {
      let n = 2;
      while (used.has((name + ' (' + n + ')').toLowerCase())) n++;
      name = name + ' (' + n + ')';
    }

    const label = loaderLabel(mcVersion, loader, loaderVersion);
    const rawId = loader + '-' + mcVersion + (label ? '-' + label : '');
    const baseId = sanitizeId(rawId).slice(0, 48);
    let id = baseId + '-' + randomToken(4);
    while (this.instances.has(id)) id = baseId + '-' + randomToken(4);

    const instance = {
      id,
      name,
      mcVersion,
      loader,
      loaderVersion,
      versionId: loader === 'vanilla' ? mcVersion : '',
      installed: false,
      installing: true,
      createdAt: Date.now(),
      lastPlayed: null,
      color: LOADER_COLORS[loader] || LOADER_COLORS.vanilla,
      presetId: preset ? preset.id : null,
      presetTitle: preset ? preset.title : '',
      presetCategory: preset ? preset.category : null,
      mods: preset ? normalizeModEntries(preset.mods) : [],
      modsInstalled: null,
      modWarnings: [],
      userMods: []
    };
    this.instances.set(id, instance);
    this._persistInstances();

    const modCount = preset && Array.isArray(preset.mods) ? preset.mods.length : 0;
    const title = preset ? 'Установка сборки «' + instance.name + '»' : 'Установка ' + instance.name;
    const sub = preset
      ? 'Minecraft ' + mcVersion + ' · ' + loaderTitle(loader) + (label ? ' ' + label : '') + (modCount ? ' · модов: ' + modCount : '')
      : (loader === 'vanilla'
        ? 'Minecraft ' + mcVersion
        : loaderTitle(loader) + (label ? ' ' + label : '') + ' · ' + mcVersion);
    const entry = this._createTask({
      kind: 'install',
      title,
      subtitle: sub,
      instanceId: id,
      stage: 'Подготовка'
    });
    entry.promise = this._runInstall(instance, entry);
    this.emitState();
    return Object.assign({}, instance);
  }

  async searchMods(opts = {}) {
    const source = String(opts.source || 'modrinth').toLowerCase() === 'curseforge' ? 'curseforge' : 'modrinth';
    const query = String(opts.query == null ? '' : opts.query).trim().slice(0, 80);
    const mcVersion = String(opts.mcVersion == null ? '' : opts.mcVersion).trim().slice(0, 24);
    const loader = String(opts.loader == null ? '' : opts.loader).trim().toLowerCase().slice(0, 16);
    const limit = Math.max(1, Math.min(30, Number(opts.limit) || 18));
    const offset = Math.max(0, Math.min(2000, Number(opts.offset) || 0));
    return searchModsImpl({ source, query, mcVersion, loader, limit, offset, apiKey: this.getCurseforgeKey() });
  }

  // Установка одного мода (из каталога «Моды») в уже установленную сборку с загрузчиком.
  installMod(instanceId, mod) {
    const inst = this.instances.get(String(instanceId || ''));
    if (!inst) throw new Error('Сборка не найдена');
    if (inst.installing) throw new Error('Сборка ещё устанавливается — дождитесь окончания');
    if (!inst.installed) throw new Error('Сначала установите сборку');
    if (!inst.loader || inst.loader === 'vanilla') {
      throw new Error('Моды можно устанавливать только в сборки с загрузчиком (Fabric, Quilt, Forge или NeoForge)');
    }
    if (!mod || typeof mod !== 'object') throw new Error('Не выбран мод');
    const source = String(mod.source || 'modrinth').toLowerCase() === 'curseforge' ? 'curseforge' : 'modrinth';
    const entry = {
      source,
      slug: String(mod.slug || '').trim().slice(0, 100),
      projectId: mod.projectId == null ? '' : String(mod.projectId).slice(0, 40),
      title: String(mod.title || mod.name || mod.slug || 'Мод').slice(0, 120),
      versionId: mod.versionId == null ? '' : String(mod.versionId).slice(0, 40),
      iconUrl: mod.iconUrl || null
    };
    if (!entry.slug && !entry.projectId) throw new Error('Не выбран мод');
    // Защита от дублей: тот же мод (по projectId или slug) уже стоит в сборке —
    // второй jar в mods ломает запуск. UI обычно скрывает такую кнопку, но
    // проверяем и здесь, на случай гонки или старого состояния.
    // Сравниваем по projectId, если он есть у обеих записей: slug бывает
    // неоднозначным (например, чужой/битый projectId с тем же slug — это не
    // тот же мод). Если projectId нет хотя бы с одной стороны — по slug.
    const installedMods = [].concat(inst.mods || [], inst.depMods || [], inst.userMods || []);
    for (const m of installedMods) {
      if (!m || typeof m !== 'object') continue;
      const src = String(m.source || 'modrinth').toLowerCase() === 'curseforge' ? 'curseforge' : 'modrinth';
      if (src !== entry.source) continue;
      const mId = m.projectId == null ? '' : String(m.projectId).toLowerCase();
      const mSlug = String(m.slug || '').trim().toLowerCase();
      const eId = entry.projectId.toLowerCase();
      const eSlug = entry.slug.toLowerCase();
      const same = eId && mId ? eId === mId : Boolean(eSlug && mSlug && eSlug === mSlug);
      if (same) throw new Error('Мод «' + (entry.title || entry.slug) + '» уже установлен в сборке');
    }

    const instance = inst;
    const title = 'Мод: ' + (entry.title || entry.slug);
    const entryTask = this._createTask({
      kind: 'mods',
      title,
      subtitle: instance.name + ' · Minecraft ' + instance.mcVersion,
      instanceId: instance.id,
      stage: 'Получение данных о моде'
    });
    const task = entryTask.task;
    const run = async () => {
      const reporter = this._createReporter(task);
      const signal = entryTask.controller.signal;
      try {
        const res = await installMods(this.ctx, instance, reporter, signal, [0, 100], [entry], {
          tolerate: false,
          apiKey: this.getCurseforgeKey(),
          existingMods: (instance.mods || []).concat(instance.depMods || [], instance.userMods || []),
          onResolved: (r) => {
            const t = r && r.title ? r.title : entry.title;
            task.title = 'Мод: ' + t;
            task.subtitle = instance.name + ' · Minecraft ' + instance.mcVersion + (r && r.versionNumber ? ' · ' + r.versionNumber : '');
          }
        });
        const done = res.installed.find((x) => x.root) || null;
        const depsInstalled = res.installed.filter((x) => !x.root);
        if (done) {
          instance.userMods = normalizeUserMods((instance.userMods || []).concat([{
            source: done.source,
            slug: done.slug,
            projectId: done.projectId,
            versionId: done.versionId,
            title: done.title,
            fileName: done.fileName,
            installedAt: Date.now()
          }]));
        }
        if (depsInstalled.length) {
          instance.depMods = normalizeDepMods((instance.depMods || []).concat(depsInstalled.map((r) => ({
            source: r.source,
            projectId: r.projectId,
            slug: r.slug,
            title: r.title,
            fileName: r.fileName,
            versionId: r.versionId,
            dependencyOf: r.dependencyOf || (done && done.title) || entry.title,
            installedAt: Date.now()
          }))));
        }
        if ((instance.userMods || []).length) instance.userModsSynced = true;
        instance.modDepsRevision = MOD_DEPS_REVISION;
        if (res.warnings && res.warnings.length) {
          instance.modWarnings = normalizeModWarnings((instance.modWarnings || []).concat(res.warnings.map((w) => ({
            source: w.source,
            slug: w.projectId || '',
            title: 'Зависимость ' + (w.projectId || ''),
            error: w.message || ''
          }))));
        }
        this._finishTask(entryTask, 'done', { stage: 'Мод установлен' });
        this._persistInstances();
        this.emitState();
        const depNote = depsInstalled.length ? ' · зависимостей: ' + depsInstalled.length : '';
        this.emitToast('success', 'Мод «' + ((done && done.title) || entry.title) + '» установлен в «' + instance.name + '»' + depNote);
      } catch (e) {
        const aborted = !!signal.aborted || isAbortError(e);
        if (aborted) {
          this._finishTask(entryTask, 'cancelled', { stage: 'Отменено' });
        } else {
          const message = (e && e.message) || String(e);
          this._finishTask(entryTask, 'error', { stage: 'Ошибка', error: message });
          this.emitToast('error', 'Не удалось установить мод: ' + message);
        }
        this.emitState();
      }
    };
    entryTask.promise = run();
    this.emitState();
    return { task: cloneTask(task), instanceId: instance.id };
  }

  listInstances() {
    return [...this.instances.values()].map((i) => Object.assign({}, i));
  }

  updateInstance(id, patch = {}) {
    const inst = this.instances.get(id);
    if (!inst) throw new Error('Сборка не найдена');
    if (patch && patch.name !== undefined) {
      const name = String(patch.name == null ? '' : patch.name).trim().slice(0, 64);
      if (!name) throw new Error('Название сборки не может быть пустым');
      inst.name = name;
    }
    this._persistInstances();
    this.emitState();
    return Object.assign({}, inst);
  }

  async removeInstance(id) {
    const inst = this.instances.get(id);
    if (!inst) return false;
    for (const entry of this.tasks.values()) {
      if (entry.task.kind === 'install' && entry.task.instanceId === id && entry.task.status === 'running') {
        try { entry.controller.abort(); } catch {}
      }
    }
    if (this.running && this.running.instanceId === id && this._gameChild) {
      try { killTree(this._gameChild); } catch {}
    }
    this.instances.delete(id);
    this._persistInstances();
    try { fs.rmSync(this.paths.instanceDir(id), { recursive: true, force: true }); } catch {}
    try { fs.rmSync(this.paths.nativesDir(id), { recursive: true, force: true }); } catch {}
    this.emitState();
    return true;
  }

  async openFolder(id) {
    const inst = this.instances.get(id);
    if (!inst) throw new Error('Сборка не найдена');
    const dir = this.paths.instanceDir(id);
    ensureDir(dir);
    if (this.shell && typeof this.shell.openPath === 'function') await this.shell.openPath(dir);
    return dir;
  }

  async openModsFolder(id) {
    const inst = this.instances.get(id);
    if (!inst) throw new Error('Сборка не найдена');
    const dir = path.join(this.paths.instanceDir(id), 'mods');
    ensureDir(dir);
    if (this.shell && typeof this.shell.openPath === 'function') await this.shell.openPath(dir);
    return dir;
  }

  listAccounts() {
    return this.accounts.map((a) => Object.assign({}, a));
  }

  addAccount(name) {
    const clean = String(name == null ? '' : name).trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
      throw new Error('Никнейм должен содержать 3–16 символов: латинские буквы, цифры или _');
    }
    if (this.accounts.some((a) => a.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error('Аккаунт с таким никнеймом уже существует');
    }
    const account = {
      id: 'acc-' + randomToken(10),
      name: clean,
      uuid: offlineUuid(clean),
      type: 'offline',
      createdAt: Date.now()
    };
    this.accounts.push(account);
    if (!this.selectedAccountId) this.selectedAccountId = account.id;
    this._persistAccounts();
    this.emitState();
    return Object.assign({}, account);
  }

  removeAccount(id) {
    const idx = this.accounts.findIndex((a) => a.id === id);
    if (idx < 0) return this.listAccounts();
    this.accounts.splice(idx, 1);
    if (this.selectedAccountId === id) {
      this.selectedAccountId = this.accounts.length ? this.accounts[0].id : null;
    }
    this._persistAccounts();
    this.emitState();
    return this.listAccounts();
  }

  selectAccount(id) {
    if (id == null) {
      this.selectedAccountId = null;
    } else {
      const acc = this.accounts.find((a) => a.id === id);
      if (!acc) throw new Error('Аккаунт не найден');
      this.selectedAccountId = acc.id;
    }
    this._persistAccounts();
    this.emitState();
    return this.selectedAccountId;
  }

  getSettings() {
    return Object.assign({}, this.settings);
  }

  updateSettings(patch) {
    const next = this.sanitizeSettings(patch || {}, this.settings);
    const javaChanged = next.javaPath !== this.settings.javaPath;
    this.settings = next;
    this.ctx.settings = next;
    if (javaChanged) invalidateJavaCache(this.ctx);
    this._persistSettings();
    this.emitState();
    return Object.assign({}, this.settings);
  }

  async detectJava() {
    invalidateJavaCache(this.ctx);
    return detectJavaImpl(this.ctx, true);
  }

  _onGameLog(instanceId, line, isErr) {
    let arr = this._logs.get(instanceId);
    if (!arr) {
      arr = [];
      this._logs.set(instanceId, arr);
    }
    arr.push(line);
    if (arr.length > 1500) arr.splice(0, arr.length - 1500);
    if (this._logStream) {
      try { this._logStream.write(line + '\n'); } catch {}
    }
    this.emit({ type: 'game-log', instanceId, line });
  }

  getLogs(instanceId) {
    return (this._logs.get(instanceId) || []).slice();
  }

  // Следим за логом уже запущенной игры: NeoForge при конфликте модов не
  // завершается, а виснет на загрузке. Если видим сломанное состояние —
  // останавливаем процесс и показываем причину, а не «вечную загрузку».
  _startBrokenGameWatch(instanceId) {
    this._stopBrokenGameWatch();
    this._brokenWatch = setInterval(() => {
      if (!this.running || this.running.instanceId !== instanceId) {
        this._stopBrokenGameWatch();
        return;
      }
      const message = brokenGameMessage(this._logs.get(instanceId));
      if (!message) return;
      this._stopBrokenGameWatch();
      try { this.emitToast('error', message); } catch {}
      try { if (this._gameChild) killTree(this._gameChild); } catch {}
    }, 1500);
    if (this._brokenWatch && typeof this._brokenWatch.unref === 'function') this._brokenWatch.unref();
  }

  _stopBrokenGameWatch() {
    if (this._brokenWatch) {
      clearInterval(this._brokenWatch);
      this._brokenWatch = null;
    }
  }

  // Отключает моды, несовместимые с уже установленными (Sable ↔ ScalableLux).
  // Файл переносим в mods-disabled, запись — в disabledMods: сборка запускается,
  // а в карточке видно, что и почему отключено. Возвращает число убранных записей.
  _disableConflictingMods(inst) {
    if (!inst) return 0;
    const lists = ['mods', 'depMods', 'userMods'];
    const all = [];
    for (const key of lists) for (const m of (Array.isArray(inst[key]) ? inst[key] : [])) all.push(m);
    const conflicts = findModConflicts(all);
    if (!conflicts.length) return 0;
    const targetOf = (m) => {
      if (!m || typeof m !== 'object') return null;
      for (const c of conflicts) {
        const slug = String(c.target.slug || '').toLowerCase();
        const pid = String(c.target.projectId || '');
        if ((slug && String(m.slug || '').toLowerCase() === slug) || (pid && String(m.projectId || '') === pid)) return c;
      }
      return null;
    };
    const instDir = this.paths.instanceDir(inst.id);
    const modsDir = path.join(instDir, 'mods');
    const disabledDir = path.join(instDir, 'mods-disabled');
    let changed = 0;
    const records = [];
    const note = (m, c) => {
      const fileName = String(m.fileName || '');
      const rec = {
        source: m.source || 'modrinth',
        slug: m.slug || c.target.slug || '',
        projectId: m.projectId || c.target.projectId || '',
        title: m.title || c.target.title || 'Мод',
        fileName,
        reason: c.reason,
        disabledAt: Date.now()
      };
      if (!records.some((x) => x.fileName === fileName && x.slug === rec.slug)) records.push(rec);
    };
    for (const key of lists) {
      const arr = Array.isArray(inst[key]) ? inst[key] : [];
      const keep = [];
      for (const m of arr) {
        const c = targetOf(m);
        if (!c) { keep.push(m); continue; }
        changed++;
        const fileName = String(m.fileName || '');
        if (fileName) {
          const src = path.join(modsDir, fileName);
          try {
            if (fs.existsSync(src)) {
              fs.mkdirSync(disabledDir, { recursive: true });
              const dst = path.join(disabledDir, fileName);
              try { if (fs.existsSync(dst)) fs.rmSync(dst, { force: true }); } catch {}
              fs.renameSync(src, dst);
              note(m, c);
            }
          } catch { /* запись всё равно убираем, чтобы не зациклиться на конфликте */ }
        }
      }
      if (keep.length !== arr.length) inst[key] = keep;
    }
    if (!changed) return 0;
    if (records.length) {
      inst.disabledMods = normalizeDisabledMods((Array.isArray(inst.disabledMods) ? inst.disabledMods : []).concat(records));
    }
    try { this._persistInstances(); } catch {}
    try {
      if (typeof this.emitToast === 'function') {
        const titles = records.map((x) => '«' + (x.title || x.slug || 'мод') + '»').join(', ') || 'мод';
        const reason = records[0] ? records[0].reason : conflicts[0].reason;
        this.emitToast('warn', 'Для совместимости отключён ' + titles + ': ' + reason + '. Файл перенесён в mods-disabled.');
      }
    } catch {}
    return changed;
  }

  // Перед запуском проверяем, что все записанные моды и их зависимости на месте.
  // Старые сборки (до появления зависимостей) не имеют fileName у модов сборки и
  // флага синхронизации — для них один раз докачиваем недостающее, не переустанавливая игру.
  // Каталог мог обновиться уже после создания сборки: например, в техно-сборку
  // добавили Create Aeronautics и Sable, а в магическую — Lodestone для Malum.
  // Для сборок с тем же Minecraft/загрузчиком докачиваем новые моды при
  // следующей синхронизации, не заставляя пересоздавать сборку вручную.
  // Сборки с другим Minecraft/загрузчиком не трогаем: смешивать моды нельзя,
  // для них normalizeInstance выставляет presetOutdated, и UI предложит
  // переустановить сборку из каталога.
  _mergePresetMods(inst) {
    if (!inst || !inst.presetId) return false;
    const preset = getPreset(inst.presetId);
    if (!preset) return false;
    if (String(preset.mcVersion) !== String(inst.mcVersion) || preset.loader !== inst.loader) return false;
    const current = normalizeModEntries(inst.mods || []);
    const depMods = Array.isArray(inst.depMods) ? inst.depMods.slice() : [];
    const keysOf = (m) => {
      const keys = [];
      if (m && m.slug) keys.push('s:' + String(m.slug).toLowerCase());
      if (m && m.projectId) keys.push('p:' + String(m.projectId).toLowerCase());
      return keys;
    };
    // Ключи уже установленных корней и пользовательских модов: такие записи
    // каталога не трогаем. Зависимости из depMods — отдельно: если запись
    // каталога уже лежит там, переносим её в корни, а не качаем второй jar.
    const haveRoots = new Set();
    for (const m of current.concat(Array.isArray(inst.userMods) ? inst.userMods : [])) {
      for (const k of keysOf(m)) haveRoots.add(k);
    }
    const haveDeps = new Set();
    for (const m of depMods) for (const k of keysOf(m)) haveDeps.add(k);
    const merged = current.slice();
    const promoted = new Set();
    let changed = false;
    for (const raw of preset.mods || []) {
      const m = normalizeModEntries([raw])[0];
      if (!m) continue;
      const keys = keysOf(m);
      if (!keys.length || keys.some((k) => haveRoots.has(k))) continue;
      // Запись уже могла быть скачана как зависимость (например, Sable для
      // Create Aeronautics). Не качаем второй jar: переносим её в корни с файлом.
      const idx = depMods.findIndex((d, di) => !promoted.has(di) && keysOf(d).some((k) => keys.includes(k)));
      let entry = m;
      if (idx >= 0) {
        const d = depMods[idx];
        entry = Object.assign({}, m, {
          source: d.source || m.source,
          projectId: d.projectId || m.projectId,
          versionId: d.versionId || m.versionId,
          fileName: d.fileName || m.fileName,
          title: m.title || d.title
        });
        promoted.add(idx);
      } else if (keys.some((k) => haveDeps.has(k))) {
        // Зависимость уже установлена в depMods — второй раз не добавляем.
        continue;
      }
      merged.push(entry);
      for (const k of keys) haveRoots.add(k);
      changed = true;
    }
    if (!changed) return false;
    inst.mods = normalizeModEntries(merged);
    if (promoted.size) inst.depMods = normalizeDepMods(depMods.filter((_, i) => !promoted.has(i)));
    return true;
  }

  async _syncModsBeforeLaunch(inst, reporter, signal) {
    this._mergePresetMods(inst);
    // Конфликтующие моды (Sable ↔ ScalableLux) отключаем до проверки «всё ли на
    // месте»: иначе ранний выход оставит сломанную сборку как есть.
    const conflictChanged = this._disableConflictingMods(inst) > 0;
    const modsAll = Array.isArray(inst.mods) ? inst.mods : [];
    const userRoots = Array.isArray(inst.userMods) ? inst.userMods : [];
    const presetRoots = modsAll.filter((m) => m && (m.slug || m.projectId || m.fileName || m.url));
    if (!presetRoots.length && !userRoots.length) return null;
    const modsDir = path.join(this.paths.instanceDir(inst.id), 'mods');
    const existing = new Set(listJarNames(modsDir).map((n) => n.toLowerCase()));
    const depMods = Array.isArray(inst.depMods) ? inst.depMods : [];
    const allRoots = presetRoots.concat(userRoots);
    const allHaveFiles = allRoots.every((m) => !!m.fileName);
    const knownFiles = allRoots.map((m) => m.fileName).concat(depMods.map((m) => m.fileName)).filter(Boolean);
    const allPresent = allHaveFiles && knownFiles.every((f) => existing.has(String(f).toLowerCase()));

    // Проверяем, появились ли новые обязательные зависимости из jar-правил
    // (malum → lodestone). Если ни один установленный мод не затронут, просто
    // запоминаем ревизию и не гоняем сеть при каждом запуске старых сборок.
    const knownMods = modsAll.concat(depMods);
    const extraDeps = [];
    for (const m of knownMods) for (const d of extraRequiredDepsFor(m)) extraDeps.push(d);
    const hasDep = (d) => knownMods.some((m) => {
      if (d.projectId && m.projectId && String(m.projectId).toLowerCase() === String(d.projectId).toLowerCase()) return true;
      if (d.slug && m.slug && String(m.slug).toLowerCase() === String(d.slug).toLowerCase()) return true;
      return false;
    });
    const missingExtra = extraDeps.filter((d) => !hasDep(d));
    const revisionOutdated = inst.modDepsRevision !== MOD_DEPS_REVISION;
    if (revisionOutdated && !missingExtra.length && !conflictChanged) {
      inst.modDepsRevision = MOD_DEPS_REVISION;
      this._persistInstances();
    }
    const needsRevisionSync = revisionOutdated && missingExtra.length > 0;
    if (inst.modsSynced === true && inst.userModsSynced === true && !needsRevisionSync && !conflictChanged && allPresent) return null;

    if (reporter && typeof reporter.phase === 'function') reporter.phase('Проверка модов и зависимостей', 0, 16);
    const res = await installMods(this.ctx, inst, reporter, signal, [0, 16], allRoots, {
      tolerate: true,
      apiKey: this.getCurseforgeKey(),
      existingMods: allRoots.concat(depMods)
    });

    // Корни: индекс 0..presetRoots.length-1 — моды сборки, дальше — userMods.
    const rootByIndex = new Map();
    for (const it of res.installed) {
      if (it.root && it.rootIndex >= 0) rootByIndex.set(it.rootIndex, it);
    }
    const mergedMods = modsAll.map((m, i) => {
      const r = rootByIndex.get(i);
      if (!r || !m || m.dep && !m.slug) return m;
      return Object.assign({}, m, {
        source: r.source || m.source,
        projectId: r.projectId || m.projectId || '',
        versionId: r.versionId || m.versionId || '',
        fileName: r.fileName || m.fileName,
        size: r.size == null ? m.size : r.size,
        sha1: r.sha1 || m.sha1
      });
    });
    const mergedUser = userRoots.map((m, j) => {
      const r = rootByIndex.get(presetRoots.length + j);
      if (!r) return m;
      return Object.assign({}, m, {
        source: r.source || m.source,
        projectId: r.projectId || m.projectId || '',
        versionId: r.versionId || m.versionId || '',
        fileName: r.fileName || m.fileName,
        title: m.title || r.title
      });
    });
    const depInstalled = res.installed.filter((x) => !x.root);
    const depMap = new Map();
    for (const d of depMods) depMap.set(String(d.fileName || d.projectId || d.slug || '').toLowerCase(), d);
    for (const r of depInstalled) {
      depMap.set(String(r.fileName || r.projectId || '').toLowerCase(), {
        source: r.source,
        projectId: r.projectId,
        slug: r.slug,
        title: r.title,
        fileName: r.fileName,
        versionId: r.versionId,
        dependencyOf: r.dependencyOf || '',
        installedAt: Date.now()
      });
    }
    inst.mods = normalizeModEntries(mergedMods);
    inst.userMods = normalizeUserMods(mergedUser);
    inst.depMods = normalizeDepMods([...depMap.values()]);
    const finalExisting = new Set(listJarNames(modsDir).map((n) => n.toLowerCase()));
    const installedRootCount = inst.mods.filter((m) => m.fileName && finalExisting.has(String(m.fileName).toLowerCase())).length;
    if (installedRootCount || !presetRoots.length) inst.modsInstalled = installedRootCount;
    const warnList = (res.failed || []).map((f) => ({ source: f.source, slug: f.slug, title: f.title, error: f.error }));
    for (const w of res.warnings || []) {
      warnList.push({ source: w.source, slug: w.projectId || '', title: 'Зависимость ' + (w.projectId || ''), error: w.message || '' });
    }
    inst.modWarnings = normalizeModWarnings(warnList);
    const ok = res.failed.length === 0;
    inst.modsSynced = ok;
    inst.userModsSynced = ok;
    if (ok) inst.modDepsRevision = MOD_DEPS_REVISION;
    this._persistInstances();
    this.emitStateSoon();
    return { installedCount: res.installedCount, failed: res.failed, warnings: res.warnings || [] };
  }

  async launch(instanceId) {
    const inst = this.instances.get(instanceId);
    if (!inst) return { ok: false, error: 'Сборка не найдена' };
    if (this.running) return { ok: false, error: 'Игра уже запущена' };
    if (inst.installing) return { ok: false, error: 'Сборка ещё устанавливается' };
    if (!inst.installed) return { ok: false, error: 'Сборка не установлена' };
    const account = this.accounts.find((a) => a.id === this.selectedAccountId);
    if (!account) return { ok: false, error: 'Добавьте аккаунт, чтобы играть' };

    const label = loaderLabel(inst.mcVersion, inst.loader, inst.loaderVersion);
    const sub = inst.loader === 'vanilla'
      ? 'Minecraft ' + inst.mcVersion
      : loaderTitle(inst.loader) + (label ? ' ' + label : '') + ' · ' + inst.mcVersion;
    const entry = this._createTask({
      kind: 'launch',
      title: 'Запуск ' + inst.name,
      subtitle: sub,
      instanceId: inst.id,
      stage: 'Подготовка к запуску'
    });
    const reporter = this._createReporter(entry.task);
    const controller = entry.controller;
    this.emitState();

    entry.promise = (async () => {
      this._logs.set(inst.id, []);
      try {
        ensureDir(this.paths.logs);
        try {
          this._logStream = fs.createWriteStream(path.join(this.paths.logs, sanitizeId(inst.id) + '.log'), { flags: 'w' });
          this._logStream.on('error', () => {});
        } catch { this._logStream = null; }

        if (inst.loader !== 'vanilla') {
          await this._syncModsBeforeLaunch(inst, reporter, controller.signal);
        }
        if (controller.signal.aborted) throw new Error('Запуск отменён');

        const result = await launchGame(this.ctx, inst, account, {
          reporter,
          signal: controller.signal,
          appVersion: this.appVersion,
          onLog: (line) => this._onGameLog(inst.id, line)
        });

        // Раньше мы сразу объявляли игру запущенной: при нехватке зависимостей
        // процесс падал за секунду, а пользователь видел лишь «Игра завершилась».
        // Ждём короткое окно и, если процесс уже вышел, показываем причину из лога.
        const early = await new Promise((resolve) => {
          let settled = false;
          const finish = (v) => { if (!settled) { settled = true; resolve(v); } };
          result.done.then((info) => finish({ exited: true, info: info || {} }), () => finish({ exited: true, info: {} }));
          const timer = setTimeout(() => finish({ exited: false }), EARLY_EXIT_WINDOW_MS);
          if (timer && typeof timer.unref === 'function') timer.unref();
        });
        if (early.exited) {
          const code = early.info && early.info.code != null ? early.info.code : -1;
          if (this._logStream) { try { this._logStream.end(); } catch {} this._logStream = null; }
          if (controller.signal.aborted) {
            this._finishTask(entry, 'cancelled', { stage: 'Отменено' });
            this.emitState();
            return { ok: false, error: 'Запуск отменён' };
          }
          const message = earlyExitMessage(this._logs.get(inst.id), code);
          this._finishTask(entry, 'error', { stage: 'Игра завершилась при запуске', error: message });
          this.emitState();
          return { ok: false, error: message };
        }

        const startedAt = Date.now();
        this._gameChild = result.child;
        this._gameDone = result.done;
        this._gameExitSeen = false;
        this.running = { instanceId: inst.id, startedAt };
        inst.lastPlayed = startedAt;
        this._persistInstances();
        this._finishTask(entry, 'done', { stage: 'Игра запущена' });
        this._startBrokenGameWatch(inst.id);
        this.emitState();
        if (this.settings.closeOnPlay && this.hooks && typeof this.hooks.hideWindow === 'function') {
          try { this.hooks.hideWindow(); } catch {}
        }
        result.done.then((info) => this._onGameExit(inst.id, info && info.code != null ? info.code : -1));
        return { ok: true };
      } catch (e) {
        const aborted = !!controller.signal.aborted || isAbortError(e);
        const message = aborted ? 'Запуск отменён' : ((e && e.message) || String(e));
        if (this._logStream) { try { this._logStream.end(); } catch {} this._logStream = null; }
        this._finishTask(entry, aborted ? 'cancelled' : 'error', { stage: aborted ? 'Отменено' : 'Ошибка запуска', error: aborted ? undefined : message });
        this.emitState();
        return { ok: false, error: message };
      }
    })();
    return entry.promise;
  }

  _onGameExit(instanceId, code) {
    if (this._gameExitSeen) return;
    this._gameExitSeen = true;
    this._stopBrokenGameWatch();
    this.running = null;
    this._gameChild = null;
    this._gameDone = null;
    if (this._logStream) {
      try { this._logStream.end(); } catch {}
      this._logStream = null;
    }
    const inst = this.instances.get(instanceId);
    if (inst) {
      inst.lastPlayed = Date.now();
      this._persistInstances();
    }
    this.emit({ type: 'game-exit', instanceId, code });
    this.emitState();
    if (this.settings.closeOnPlay && this.hooks && typeof this.hooks.showWindow === 'function') {
      try { this.hooks.showWindow(); } catch {}
    }
  }

  async kill() {
    const child = this._gameChild;
    const done = this._gameDone;
    if (!child) return;
    try { killTree(child); } catch {}
    if (done) {
      await Promise.race([
        Promise.resolve(done).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 5000))
      ]);
    }
  }

  dispose() {
    this._disposed = true;
    this._stopBrokenGameWatch();
    if (this._emitTimer) {
      clearTimeout(this._emitTimer);
      this._emitTimer = null;
    }
    for (const entry of this.tasks.values()) {
      if (entry.task.status === 'running') {
        try { entry.controller.abort(); } catch {}
      }
    }
    if (this._logStream) {
      try { this._logStream.end(); } catch {}
      this._logStream = null;
    }
  }
}

export function createManager(opts) {
  return new Manager(opts);
}
