// Закрытие зависимостей модов (Modrinth): обязательные зависимости корней,
// затем их зависимости, с защитой от циклов и дубликатов. Необязательные
// (optional), встроенные (embedded) и несовместимые (incompatible) не ставим.
import { getModrinthVersion, resolveModrinth } from './mods.js';
import { isAbortError } from './util.js';
import { extraRequiredDepsFor, isOptionalMetadataDependency } from '../../shared/mod-deps.js';

// Устаревшие/битые project_id в метаданных Modrinth. cC0JkO8i встречается
// в ars-creo 5.4.0 как обязательная зависимость, но такого проекта больше нет;
// в версиях 4.x та же зависимость указана как TKB6INcv (Ars Nouveau).
export const MODRINTH_DEP_ALIASES = Object.freeze({
  cC0JkO8i: 'TKB6INcv'
});

export const MAX_DEP_MODS = 100;
const DEP_CONCURRENCY = 4;

function modKey(entry) {
  if (!entry) return '';
  if (entry.source === 'curseforge') return 'cf:' + String(entry.projectId || entry.slug || '').toLowerCase();
  return 'mr:' + String(entry.projectId || entry.slug || '').toLowerCase();
}

export function requiredModrinthDependencies(entry) {
  if (!entry || entry.source !== 'modrinth' || !Array.isArray(entry.dependencies)) return [];
  return entry.dependencies.filter((d) => d && d.type === 'required' && (d.projectId || d.versionId));
}

// Корни важнее: если зависимость уже присутствует среди корней (по projectId или slug),
// второй экземпляр не ставим. Иначе два jar'а одного мода ломают запуск.
export function dependencyAlreadyPresent(rootEntries, depEntry) {
  const wanted = new Set();
  const rk = modKey(depEntry);
  if (rk) wanted.add(rk);
  if (depEntry && depEntry.slug) wanted.add('mr:' + String(depEntry.slug).toLowerCase());
  for (const root of Array.isArray(rootEntries) ? rootEntries : []) {
    if (!root) continue;
    const keys = [modKey(root)];
    if (root.slug) keys.push('mr:' + String(root.slug).toLowerCase());
    if (root.projectId) keys.push('mr:' + String(root.projectId).toLowerCase());
    if (keys.some((k) => k && wanted.has(k))) return true;
  }
  return false;
}

// roots — уже разрешённые корневые моды (с projectId/slug/dependencies).
// options: mcVersion, loader, signal, existingFiles, existingMods, onProgress, tolerate
// existingMods — уже установленные в сборку моды (корни, пользовательские, ранее
// скачанные зависимости): их не планируем повторно и не качаем второй jar.
// Возвращает { dependencies, failed, warnings, scanned }.
export async function resolveModDependencies(roots, opts = {}) {
  const rootList = (Array.isArray(roots) ? roots : []).filter(Boolean);
  const existingList = (Array.isArray(opts.existingMods) ? opts.existingMods : []).filter(Boolean);
  const presentList = rootList.concat(existingList);
  const mcVersion = String(opts.mcVersion == null ? '' : opts.mcVersion).trim();
  const loader = opts.loader;
  const existingFiles = Array.isArray(opts.existingFiles) ? opts.existingFiles.map((x) => String(x || '').toLowerCase()) : [];
  const dependencies = [];
  const failed = [];
  const warnings = [];
  const seen = new Set();
  for (const root of presentList) {
    const k = modKey(root);
    if (k && k !== 'mr:') seen.add(k);
    if (root.slug) seen.add('mr:' + String(root.slug).toLowerCase());
    if (root.projectId) seen.add('mr:' + String(root.projectId).toLowerCase());
  }
  const queue = [];
  const scheduled = new Set();
  const enqueue = (dep, parent) => {
    const original = String(dep.projectId || '');
    const aliased = MODRINTH_DEP_ALIASES[original] || original;
    const fingerprint = 'mr:' + String(aliased || dep.versionId || '').toLowerCase();
    if (!fingerprint || fingerprint === 'mr:') return;
    if (seen.has(fingerprint) || scheduled.has(fingerprint)) return;
    // Если версия привязана к проекту, которого нет в алфавите, а сам проект
    // уже есть среди корней по slug — не планируем.
    scheduled.add(fingerprint);
    queue.push({ dep, parent, projectId: aliased, originalProjectId: original, alias: aliased !== original });
  };
  // Проверенные вручную зависимости из jar (src/shared/mod-deps.js): Modrinth
  // иногда не указывает их в version.dependencies (malum → lodestone).
  const enqueueAll = (entry) => {
    for (const dep of requiredModrinthDependencies(entry)) {
      // В метаданных Modrinth зависимость может быть required, а в jar —
      // optional (c2me-ocl → scalablelux). Если она ещё и конфликтует с
      // модами сборки, не ставим её вовсе.
      if (isOptionalMetadataDependency(entry, dep)) continue;
      enqueue(dep, entry);
    }
    for (const dep of extraRequiredDepsFor(entry)) enqueue({ projectId: dep.projectId, versionId: dep.versionId || '', slug: dep.slug || '', title: dep.title || '' }, entry);
  };
  for (const root of rootList) enqueueAll(root);
  let failedDeps = 0;
  let processed = 0;
  let totalHint = queue.length;
  while (queue.length) {
    const batch = queue.splice(0, DEP_CONCURRENCY);
    const settled = await Promise.all(batch.map(async (job) => {
      try {
        let projectKey = job.projectId;
        const versionId = job.dep.versionId || '';
        if (!projectKey && versionId) {
          const v = await getModrinthVersion(versionId, { signal: opts.signal });
          projectKey = v && v.project_id ? String(v.project_id) : '';
        }
        if (!projectKey) throw new Error('зависимость не указывает ни проект, ни версию');
        const resolved = await resolveModrinth({
          projectId: projectKey,
          versionId,
          requireCompatible: true,
          mcVersion,
          loader,
          preferFileNames: existingFiles,
          signal: opts.signal
        });
        return { ok: true, job, resolved };
      } catch (e) {
        if ((opts.signal && opts.signal.aborted) || isAbortError(e)) return { abort: e };
        return { ok: false, job, error: e };
      }
    }));
    for (const s of settled) {
      if (s.abort) throw s.abort;
      processed++;
      const parentTitle = String((s.job.parent && (s.job.parent.title || s.job.parent.slug)) || 'Мод');
      const dep = s.job.dep;
      if (s.ok) {
        const r = s.resolved;
        if (dependencyAlreadyPresent(presentList, r) || seen.has(modKey(r))) continue;
        if (dependencies.length >= MAX_DEP_MODS) {
          warnings.push({
            source: 'modrinth',
            projectId: String(r.projectId || ''),
            dependencyOf: parentTitle,
            message: 'Слишком много зависимостей (лимит ' + MAX_DEP_MODS + '); часть пропущена'
          });
          continue;
        }
        seen.add(modKey(r));
        if (r.slug) seen.add('mr:' + String(r.slug).toLowerCase());
        r.dependencyOf = parentTitle;
        r.dependencyOfSlug = String((s.job.parent && s.job.parent.slug) || '');
        r.dependencyOfProjectId = String((s.job.parent && s.job.parent.projectId) || '');
        r.dependencyType = 'required';
        if (s.job.alias) {
          r.resolvedFromAlias = s.job.originalProjectId;
        }
        dependencies.push(r);
        enqueueAll(r);
      } else {
        const err = s.error || new Error('неизвестная ошибка');
        const message = String(err.message || err);
        const label = String((dep.projectId || dep.versionId || 'без идентификатора'));
        const missingProject = /не найден/i.test(message) && !/версия/i.test(message);
        if (missingProject) {
          warnings.push({
            source: 'modrinth',
            projectId: s.job.originalProjectId || s.job.projectId || '',
            versionId: dep.versionId || '',
            dependencyOf: parentTitle,
            message: 'Зависимость «' + label + '» (ID ' + label + ') не найдена на Modrinth и пропущена'
          });
        } else {
          failedDeps++;
          const depTitle = /«([^»]+)»/.exec(message);
          const title = depTitle ? depTitle[1] : label;
          failed.push({
            index: rootList.length + failedDeps - 1,
            source: 'modrinth',
            projectId: s.job.projectId || '',
            slug: s.job.projectId || '',
            title,
            dependency: true,
            dependencyOf: parentTitle,
            error: 'Не удалось получить зависимость «' + title + '» (нужна для «' + parentTitle + '»): ' + message
          });
        }
      }
      totalHint = Math.max(totalHint, processed + queue.length);
      if (typeof opts.onProgress === 'function') {
        try { opts.onProgress(processed, totalHint); } catch {}
      }
    }
  }
  return { dependencies, failed, warnings, scanned: processed };
}
