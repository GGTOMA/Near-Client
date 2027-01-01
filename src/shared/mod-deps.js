// Обязательные зависимости, которые мод объявляет в своём jar, но которых нет
// в метаданных версии на Modrinth. Без них NeoForge/Forge останавливает загрузку
// с ошибкой «Missing or unsupported mandatory dependencies» ещё до меню.
//
// Используется и сборщиком каталога (scripts/build-presets.mjs), и рантаймом
// (src/main/core/moddeps.js), чтобы новые установки и уже созданные сборки
// получали одинаковый набор зависимостей.
//
// Правило добавляем только после проверки реального jar (META-INF/neoforge.mods.toml
// или META-INF/mods.toml) и живого запуска. Проверено 29.12.2026:
//   malum-1.21.1-1.8.2.jar → mandatory lodestone [1.8.2,)
//   Modrinth version BIbVs1fo (malum 1.8.2) → dependencies: []
//   lodestonelib 1.8.2 (CohX6yP1) → project bN3xUWdo, 1.21.1 neoforge, deps: []
export const JAR_REQUIRED_DEPS = Object.freeze([
  Object.freeze({
    forSlugs: Object.freeze(['malum']),
    forProjectIds: Object.freeze(['jgzwYsAN']),
    dep: Object.freeze({
      slug: 'lodestonelib',
      title: 'Lodestone',
      projectId: 'bN3xUWdo',
      // 1.8.2 — ровно та версия, которую требует malum 1.8.2; новее для 1.21.1 нет.
      versionId: 'CohX6yP1'
    }),
    reason: 'malum 1.8.2 требует lodestone [1.8.2,), в метаданных Modrinth зависимость не указана'
  })
]);

// Modrinth иногда помечает необязательную зависимость как required. Ставить
// её нельзя, если она конфликтует с модом сборки. Проверено 29.12.2026 по jar:
//   c2me-neoforge-opts-accel-opencl 0.4.0-alpha.0.124 → nested neoforge.mods.toml:
//     scalablelux — optional (versionRange "*")
//   при этом Modrinth version 4m9iAiSY → scalablelux dependency_type "required"
//   sable 2.0.7 → scalablelux type "incompatible" (без диапазона)
// Поэтому для c2me-ocl ScalableLux не автодокачиваем, а уже установленный
// ScalableLux отключаем при наличии Sable (см. MOD_CONFLICTS).
export const MODRINTH_OPTIONAL_DEPS = Object.freeze([
  Object.freeze({
    forSlugs: Object.freeze(['c2me-ocl']),
    forProjectIds: Object.freeze(['qtPMklut']),
    depSlugs: Object.freeze(['scalablelux']),
    depProjectIds: Object.freeze(['Ps1zyz6x']),
    reason: 'ScalableLux необязателен для C2ME OpenCL (так в jar), а в метаданных Modrinth ошибочно указан required'
  })
]);

// Несовместимости, которые NeoForge проверяет до меню и из-за которых игра
// зависает на загрузке («broken mod state»). Правило описывает, какой мод
// оставляем, а какой отключаем (файл переносится в mods-disabled).
export const MOD_CONFLICTS = Object.freeze([
  Object.freeze({
    keepSlugs: Object.freeze(['sable']),
    keepProjectIds: Object.freeze(['T9PomCSv']),
    disable: Object.freeze([
      Object.freeze({ slug: 'scalablelux', projectId: 'Ps1zyz6x', title: 'ScalableLux' })
    ]),
    reason: 'Sable (Create Aeronautics) несовместим со ScalableLux'
  })
]);

// Версия правил. Хранится в инстансе: после обновления правил один раз
// перепроверяем зависимости уже установленных сборок (иначе старая сборка
// с malum никогда не докачала бы lodestone — modsSynced у неё уже true).
export const MOD_DEPS_REVISION = '2026-12-29.2';

// Возвращает массив {slug, title, projectId, versionId?} для записи мода
// (корня или уже установленной зависимости). Сопоставление — по slug или projectId.
export function extraRequiredDepsFor(entry) {
  if (!entry) return [];
  const slug = String(entry.slug || '');
  const projectId = String(entry.projectId || '');
  const out = [];
  for (const rule of JAR_REQUIRED_DEPS) {
    if (!rule.forSlugs.includes(slug) && !rule.forProjectIds.includes(projectId)) continue;
    out.push(Object.assign({}, rule.dep, { reason: rule.reason }));
  }
  return out;
}

function matchesMod(entry, slugs, projectIds) {
  if (!entry) return false;
  const slug = String(entry.slug || '').toLowerCase();
  const projectId = String(entry.projectId || '');
  return (slug && slugs.includes(slug)) || (projectId && projectIds.includes(projectId));
}

// true, если зависимость из метаданных Modrinth нужно пропустить, потому что
// в самом jar она необязательна и конфликтует с другими модами.
export function isOptionalMetadataDependency(parent, dep) {
  if (!parent || !dep) return false;
  for (const rule of MODRINTH_OPTIONAL_DEPS) {
    if (!matchesMod(parent, rule.forSlugs, rule.forProjectIds)) continue;
    if (matchesMod(dep, rule.depSlugs, rule.depProjectIds)) return true;
    const depPid = String(dep.projectId || dep.project_id || '');
    if (depPid && rule.depProjectIds.includes(depPid)) return true;
  }
  return false;
}

// Возвращает список конфликтов для активного набора модов:
// [{ target: {slug, projectId, title}, keeper, reason }].
export function findModConflicts(entries) {
  const list = (Array.isArray(entries) ? entries : []).filter((m) => m && typeof m === 'object');
  const out = [];
  for (const rule of MOD_CONFLICTS) {
    const keeper = list.find((m) => matchesMod(m, rule.keepSlugs, rule.keepProjectIds));
    if (!keeper) continue;
    for (const target of rule.disable) {
      if (list.some((m) => matchesMod(m, [target.slug], [target.projectId]))) {
        out.push({ target: Object.assign({}, target), keeper, reason: rule.reason });
      }
    }
  }
  return out;
}
