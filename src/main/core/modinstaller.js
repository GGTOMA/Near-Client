import fs from 'node:fs';
import path from 'node:path';
import { downloadFile } from './http.js';
import { ensureDir, isAbortError } from './util.js';
import { resolveModEntry, safeFileName } from './mods.js';
import { resolveModDependencies } from './moddeps.js';

function clampFrac(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(1, x));
}

// Мини-обёртка над reporter менеджера: фаза + диапазон прогресса [from, to].
function makeSection(reporter, from, to) {
  const a = Number.isFinite(from) ? from : 0;
  const b = Number.isFinite(to) ? to : 100;
  return {
    phase(label) {
      if (!reporter || typeof reporter.phase !== 'function') return;
      try { reporter.phase(label, a, b); } catch {}
    },
    set(frac, bytes, totalBytes) {
      if (!reporter || typeof reporter.set !== 'function') return;
      try { reporter.set(clampFrac(frac), bytes, totalBytes); } catch {}
    }
  };
}

function failInfo(entry, i, e) {
  const src = entry && entry.source === 'curseforge' ? 'curseforge' : (entry && entry.source === 'modrinth' ? 'modrinth' : ((entry && entry.source) || 'modrinth'));
  return {
    index: i,
    source: src,
    slug: String((entry && (entry.slug || entry.projectId || entry.fileName || entry.title)) || ''),
    title: String((entry && (entry.title || entry.name || entry.slug || entry.fileName)) || 'Мод'),
    error: (e && e.message) || String(e)
  };
}

function listExistingJars(modsDir) {
  try { return fs.readdirSync(modsDir).filter((n) => /\.jar$/i.test(n)).sort(); } catch { return []; }
}

// Параллельное (до 4) получение данных о файлах корневых модов.
// tolerant=true: ошибки отдельных модов не валят установку, а попадают в failed.
// preferFileNames: имена уже лежащих в mods jar'ов — чтобы починка не качала
// заново другую версию того же мода и не плодила дубликаты.
export async function resolveModsPlan(mods, opts = {}) {
  const list = Array.isArray(mods) ? mods : [];
  const total = list.length;
  const resolved = new Array(total).fill(null);
  const failed = [];
  const tolerant = opts.tolerate !== false;
  const concurrency = Math.max(1, Math.min(Number(opts.concurrency) || 4, 6));
  const onResolved = typeof opts.onResolved === 'function' ? opts.onResolved : null;
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const preferFileNames = Array.isArray(opts.preferFileNames) ? opts.preferFileNames : [];
  let next = 0;
  let done = 0;
  const workers = Array.from({ length: Math.min(concurrency, total) }, async () => {
    while (true) {
      const i = next++;
      if (i >= total) break;
      const entry = list[i];
      try {
        const r = await resolveModEntry(entry, {
          mcVersion: opts.mcVersion,
          loader: opts.loader,
          apiKey: opts.apiKey,
          signal: opts.signal,
          preferFileNames,
          requireCompatible: true
        });
        resolved[i] = r;
        if (onResolved) { try { onResolved(r); } catch {} }
      } catch (e) {
        if ((opts.signal && opts.signal.aborted) || isAbortError(e)) throw e;
        const fail = failInfo(entry, i, e);
        if (!tolerant) {
          const err = new Error('Не удалось получить мод «' + fail.title + '»: ' + fail.error);
          err.cause = e;
          throw err;
        }
        failed.push(fail);
      }
      done++;
      if (onProgress) { try { onProgress(done, total); } catch {} }
    }
  });
  await Promise.all(workers);
  failed.sort((a, b) => a.index - b.index);
  return { resolved, failed, total };
}

export function modsDirFor(ctx, instanceId) {
  return path.join(ctx.paths.instanceDir(instanceId), 'mods');
}

function uniqueFileName(fileName, taken) {
  let name = safeFileName(fileName, 'mod.jar');
  if (!taken.has(name.toLowerCase())) return name;
  const ext = path.extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  const suffix = ext || '.jar';
  let n = 2;
  while (taken.has((stem + '-' + n + suffix).toLowerCase())) n++;
  return stem + '-' + n + suffix;
}

// Скачивание модов в <instanceDir>/mods вместе с обязательными зависимостями.
// Возвращает { total, totalWithDependencies, installed, failed, warnings, modsDir }.
// tolerant=true (по умолчанию): неудачные моды попадают в failed, установка продолжается.
export async function installMods(ctx, instance, reporter, signal, range, mods, opts = {}) {
  const list = Array.isArray(mods) ? mods : [];
  const from = Array.isArray(range) && Number.isFinite(Number(range[0])) ? Number(range[0]) : 0;
  const to = Array.isArray(range) && Number.isFinite(Number(range[1])) ? Number(range[1]) : 100;
  const modsDir = modsDirFor(ctx, instance.id);
  const result = {
    total: list.length,
    totalWithDependencies: list.length,
    dependenciesCount: 0,
    installed: [],
    failed: [],
    warnings: [],
    modsDir,
    installedCount: 0
  };
  const tolerant = opts.tolerate !== false;
  if (!list.length) {
    const sec = makeSection(reporter, from, to);
    sec.phase('Моды не требуются');
    sec.set(1);
    return result;
  }
  ensureDir(modsDir);
  const existingFiles = listExistingJars(modsDir);
  const resolveEnd = from + (to - from) * 0.22;
  const depsEnd = from + (to - from) * 0.34;
  const resolveSec = makeSection(reporter, from, resolveEnd);
  resolveSec.phase('Получение данных о модах');
  resolveSec.set(0);
  const mcVersion = instance.mcVersion || opts.mcVersion;
  const loader = instance.loader || opts.loader;
  const plan = await resolveModsPlan(list, {
    mcVersion,
    loader,
    apiKey: opts.apiKey,
    signal,
    tolerate: tolerant,
    concurrency: opts.concurrency,
    preferFileNames: existingFiles,
    onResolved: opts.onResolved,
    onProgress: (done, total) => resolveSec.set(total ? done / total : 1)
  });

  // Обязательные зависимости: только для успешно разрешённых корней.
  // Корни, уже присутствующие в списке, не дублируются (см. moddeps.js).
  const depSec = makeSection(reporter, resolveEnd, depsEnd);
  depSec.phase('Зависимости модов');
  depSec.set(0);
  const depPlan = await resolveModDependencies(plan.resolved.filter(Boolean), {
    mcVersion,
    loader,
    signal,
    existingFiles,
    existingMods: Array.isArray(opts.existingMods) ? opts.existingMods : [],
    onProgress: (done, total) => depSec.set(total ? done / total : 1)
  });
  result.warnings = depPlan.warnings.slice();
  result.dependenciesCount = depPlan.dependencies.length;
  const failed = plan.failed.slice();
  let depFailureIndex = list.length;
  for (const f of depPlan.failed) failed.push(Object.assign({}, f, { index: depFailureIndex++ }));
  result.failed = failed; // временно; финальная форма — ниже, после скачивания
  const firstDepFailure = depPlan.failed[0];
  if (!tolerant && firstDepFailure) {
    const err = new Error(firstDepFailure.error || 'Не удалось получить зависимости мода');
    throw err;
  }

  // Раскладываем файлы по папке mods: сначала корни (в исходном порядке),
  // затем зависимости. Совпадения имён разрешаем суффиксом -2, -3...
  const taken = new Set();
  const items = [];
  for (let i = 0; i < plan.resolved.length; i++) {
    const r = plan.resolved[i];
    if (!r) continue;
    const baseName = r.fileName || (r.slug ? r.slug + '.jar' : 'mod.jar');
    const fileName = uniqueFileName(baseName, taken);
    taken.add(fileName.toLowerCase());
    items.push(Object.assign({}, r, { index: i, root: true, rootIndex: i, fileName, dest: path.join(modsDir, fileName) }));
  }
  let depIndex = list.length;
  for (const r of depPlan.dependencies) {
    const baseName = r.fileName || (r.slug ? r.slug + '.jar' : 'mod.jar');
    const fileName = uniqueFileName(baseName, taken);
    taken.add(fileName.toLowerCase());
    items.push(Object.assign({}, r, {
      index: depIndex++,
      root: false,
      rootIndex: -1,
      dependencyOf: r.dependencyOf || '',
      fileName,
      dest: path.join(modsDir, fileName)
    }));
  }

  const dlSec = makeSection(reporter, depsEnd, to);
  dlSec.phase('Скачивание модов');
  const totalKnown = items.reduce((sum, it) => sum + (Number.isFinite(it.size) && it.size > 0 ? it.size : 0), 0);
  const perItem = new Array(items.length).fill(0);
  let completed = 0;
  const emitProgress = () => {
    let bytes = 0;
    for (const v of perItem) bytes += v;
    let frac;
    if (!items.length) frac = 1;
    else if (!totalKnown) frac = completed / items.length;
    else frac = Math.min(0.995, Math.max(bytes / totalKnown, (completed / items.length) * 0.9));
    dlSec.set(items.length ? frac : 1, bytes, totalKnown || null);
  };
  emitProgress();

  let next = 0;
  const concurrency = Math.max(1, Math.min(Number(opts.concurrency) || 4, items.length || 1));
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) break;
      const it = items[i];
      const knownSize = Number.isFinite(it.size) && it.size >= 0 ? it.size : undefined;
      try {
        const r = await downloadFile(it.url, it.dest, {
          size: knownSize,
          sha1: it.sha1 || undefined,
          signal,
          onBytes: (delta) => {
            perItem[i] = Math.max(0, perItem[i] + Number(delta || 0));
            emitProgress();
          }
        });
        if (r && r.skipped) perItem[i] = Math.max(perItem[i], Number(r.bytes) || knownSize || 0);
        else if (knownSize > 0) perItem[i] = knownSize;
        completed++;
        emitProgress();
        result.installed.push({
          index: it.index,
          root: !!it.root,
          rootIndex: it.rootIndex,
          dependencyOf: it.dependencyOf || '',
          source: it.source || 'modrinth',
          projectId: it.projectId || '',
          slug: it.slug || '',
          title: it.title || it.slug || it.fileName,
          versionId: it.versionId || '',
          versionNumber: it.versionNumber || '',
          fileName: it.fileName,
          path: it.dest,
          size: it.size == null ? null : Number(it.size),
          direct: !!it.direct
        });
      } catch (e) {
        if ((signal && signal.aborted) || isAbortError(e)) throw e;
        const fail = failInfo({ source: it.source, slug: it.slug, title: it.title || it.fileName }, it.index, e);
        if (!tolerant) {
          const err = new Error('Не удалось скачать мод «' + fail.title + '»: ' + fail.error);
          err.cause = e;
          throw err;
        }
        failed.push(fail);
        completed++;
        emitProgress();
      }
    }
  });
  await Promise.all(workers);

  result.installed.sort((a, b) => a.index - b.index);
  result.failed = failed.sort((a, b) => a.index - b.index).map((f) => {
    const out = { source: f.source, slug: f.slug, title: f.title, error: f.error };
    if (f.dependency) {
      out.dependency = true;
      out.dependencyOf = f.dependencyOf || '';
      out.projectId = f.projectId || '';
    }
    return out;
  });
  result.installedCount = result.installed.length;
  result.totalWithDependencies = items.length;
  dlSec.set(1, totalKnown || null, totalKnown || null);
  return result;
}
