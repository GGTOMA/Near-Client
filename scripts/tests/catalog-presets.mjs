// Готовые сборки Near Client: 20 сценариев, 238 корневых модов и 116 обязательных
// зависимостей (всего 354 записи), 3 прямых CurseForge-файла.
import { PRESETS, PRESET_CATEGORIES, getPreset, presetModCount } from '../../src/shared/presets.js';

export async function runPresetTests({ group, check, eq }) {
  await group('Готовые сборки: каталог из 20 пресетов', async () => {
    eq(PRESETS.length, 20, 'в каталоге 20 готовых сборок');
    eq(new Set(PRESETS.map((p) => p.id)).size, 20, 'id сборок уникальны');
    eq(new Set(PRESETS.map((p) => p.title)).size, 20, 'названия сборок уникальны');
    eq(PRESET_CATEGORIES.length, 20, '20 категорий в каталоге');

    const catSet = new Set(PRESETS.map((p) => p.category));
    eq(catSet.size, 20, 'у каждой сборки своя категория');
    check([...catSet].every((c) => PRESET_CATEGORIES.includes(c)), 'все категории сборок входят в PRESET_CATEGORIES');
    for (const c of ['Оптимизация', 'Креатив', 'Приключение', 'Сервер', 'SMP', 'Хоррор', 'Технологии', 'Магия', 'RPG', 'Квесты', 'Исследование', 'PvP', 'Декор', 'Хардкор', 'Автоматизация', 'Ферма', 'Семья', 'Уют', 'Классика', 'Ваниль+']) {
      check(catSet.has(c), 'сценарий «' + c + '» покрыт');
    }

    const expected = {
      'fps-boost': 'Оптимизация',
      'creative-studio': 'Креатив',
      'adventure-call': 'Приключение',
      'server-toolkit': 'Сервер',
      'smp-community': 'SMP',
      'horror-night': 'Хоррор',
      'tech-works': 'Технологии',
      'arcane-academy': 'Магия',
      'blade-and-destiny': 'RPG',
      'hero-chronicle': 'Квесты',
      'distant-lands': 'Исследование',
      'arena-pvp': 'PvP',
      'decor-studio': 'Декор',
      'one-life': 'Хардкор',
      'factory-floor': 'Автоматизация',
      'harvest-farm': 'Ферма',
      'family-coop': 'Семья',
      'cozy-evening': 'Уют',
      'golden-classic': 'Классика',
      'vanilla-plus': 'Ваниль+'
    };
    check(Object.entries(expected).every(([id, cat]) => { const p = getPreset(id); return !!p && p.category === cat; }), 'id сборок соответствуют сценариям');

    const isStr = (s) => typeof s === 'string' && s.trim().length > 0;
    check(PRESETS.every((p) => isStr(p.id) && isStr(p.title) && isStr(p.tagline) && isStr(p.description) && isStr(p.accent) && isStr(p.icon) && isStr(p.mcVersion) && isStr(p.loader)), 'у всех сборок заполнены обязательные поля');
    check(PRESETS.every((p) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.id)), 'id сборок в kebab-case');
    check(PRESETS.every((p) => /^#[0-9a-f]{6}$/i.test(p.accent)), 'акцентные цвета заданы HEX');
    eq(new Set(PRESETS.map((p) => p.accent)).size, 20, 'акцентные цвета уникальны');
    check(PRESETS.every((p) => /^[A-Z][A-Za-z]+$/.test(p.icon)), 'иконки заданы именами Lucide');
    check(PRESETS.every((p) => /^\d+\.\d+(?:\.\d+)?$/.test(p.mcVersion)), 'версии Minecraft записаны корректно');
    check(PRESETS.every((p) => ['fabric', 'quilt', 'forge', 'neoforge'].includes(p.loader)), 'каждая сборка использует Fabric, Quilt, Forge или NeoForge');
    check(PRESETS.every((p) => isStr(p.loaderVersion)), 'у каждой сборки указана версия загрузчика');
    check(PRESETS.every((p) => p.tagline.length >= 20 && p.description.length >= 90), 'слоганы и описания содержательные');

    const combos = [...new Set(PRESETS.map((p) => p.mcVersion + '|' + p.loader + '|' + p.loaderVersion))].sort();
    eq(combos.join(' | '), [
      '1.20.1|forge|1.20.1-47.4.32',
      '1.21.1|fabric|0.20.1',
      '1.21.1|neoforge|21.1.268',
      '1.21.11|fabric|0.20.1',
      '26.4.1|fabric|0.20.1',
      '26.4.1|quilt|0.31.0-beta.9'
    ].sort().join(' | '), 'связки Minecraft + загрузчик соответствуют проверенным');

    const totalMods = PRESETS.reduce((sum, p) => sum + p.mods.length, 0);
    eq(totalMods, 354, 'всего записей в каталоге: 354 (корни + зависимости)');
    const rootCount = (p) => p.mods.filter((m) => !m.dep).length;
    const depCount = (p) => p.mods.filter((m) => m.dep).length;
    eq(PRESETS.reduce((n, p) => n + rootCount(p), 0), 238, 'корневых модов в каталоге: 238');
    eq(PRESETS.reduce((n, p) => n + depCount(p), 0), 116, 'обязательных зависимостей в каталоге: 116');
    eq(new Set(PRESETS.flatMap((p) => p.mods.map((m) => m.slug))).size, 235, 'уникальных модов с учётом зависимостей: 235');
    eq(new Set(PRESETS.flatMap((p) => p.mods.filter((m) => !m.dep).map((m) => m.slug))).size, 171, 'уникальных корневых модов: 171');
    check(PRESETS.every((p) => rootCount(p) >= 10 && rootCount(p) <= 14), 'в каждой сборке 10–14 корневых модов');
    check(PRESETS.every((p) => depCount(p) >= 0 && rootCount(p) + depCount(p) >= 10), 'зависимости дополняют сборку, а не заменяют корни');
    check(PRESETS.every((p) => new Set(p.mods.map((m) => m.slug || m.fileName)).size === p.mods.length), 'внутри сборки моды не дублируются');
    eq(PRESETS.reduce((n, p) => n + presetModCount(p), 0), 354, 'presetModCount суммируется в 354');
    check(PRESETS.every((p) => p.mods.filter((m) => m.dep).every((m) => m.dep === true && typeof m.dependencyOf === 'string' && m.dependencyOf.length > 0 && p.mods.some((x) => x.slug === m.dependencyOf))), 'у каждой зависимости указан родитель внутри той же сборки');
    check(PRESETS.every((p) => p.mods.filter((m) => !m.dep).every((m) => m.dep === undefined && m.dependencyOf === undefined)), 'у корневых модов нет служебных пометок зависимости');
    // Цепочка зависимостей не должна быть циклической (родитель -> зависимость).
    let depCycles = 0;
    for (const p of PRESETS) {
      const bySlug = new Map(p.mods.map((m) => [m.slug, m]));
      for (const m of p.mods) {
        if (!m.dep) continue;
        const seen = new Set([m.slug]);
        let cur = m;
        while (cur && cur.dep) {
          if (seen.has(cur.dependencyOf)) { depCycles++; break; }
          seen.add(cur.dependencyOf);
          cur = bySlug.get(cur.dependencyOf);
          if (!cur) break;
        }
      }
    }
    eq(depCycles, 0, 'граф зависимостей сборок ацикличен');
    const smp = getPreset('smp-community');
    check(!!smp && !smp.mods.some((m) => m.slug === 'emotecraft') && smp.mods.some((m) => m.slug === 'chat-heads'), 'SMP: emotecraft с недоступной зависимостью заменён на chat-heads');
    const arcane = getPreset('arcane-academy');
    check(!!arcane && arcane.mods.some((m) => m.slug === 'modonomicon' && m.dep) && arcane.mods.some((m) => m.slug === 'playeranimator' && m.dep) && arcane.mods.some((m) => m.slug === 'create' && m.dep), 'Магия: обязательные зависимости occultism/create добавлены');
    check(!!arcane && arcane.mods.some((m) => m.slug === 'ars-creo') && arcane.mods.some((m) => m.slug === 'ars-nouveau'), 'Магия: ars-creo и ars-nouveau разрешены (алиас битого ID)');
    check(!!arcane && arcane.mods.some((m) => m.slug === 'malum') && arcane.mods.some((m) => m.slug === 'lodestonelib' && m.dep && m.dependencyOf === 'malum'), 'Магия: Lodestone добавлен как зависимость Malum (её нет в метаданных Modrinth)');
    const tech = getPreset('tech-works');
    check(!!tech && ['cloth-config', 'guideme', 'create-dragons-plus', 'kotlin-for-forge'].every((s) => tech.mods.some((m) => m.slug === s && m.dep)), 'Технокузница: зависимости powah/create-аддонов добавлены');
    check(!!tech && tech.mods.some((m) => m.slug === 'create-aeronautics' && !m.dep) && tech.mods.some((m) => m.slug === 'mekanism' && !m.dep), 'Технокузница: Create Aeronautics и Mekanism в корневых модах');
    check(!!tech && tech.mods.some((m) => m.slug === 'sable' && m.dep && m.dependencyOf === 'create-aeronautics'), 'Технокузница: Sable добавлен как зависимость Create Aeronautics');
    check(!!tech && tech.mcVersion === '1.21.1' && tech.loader === 'neoforge' && tech.loaderVersion === '21.1.268', 'Технокузница: 1.21.1 NeoForge 21.1.268');
    const factory = getPreset('factory-floor');
    check(!!factory && factory.mcVersion === '1.21.1' && factory.loader === 'neoforge' && factory.loaderVersion === '21.1.268', 'Завод под ключ: современный 1.21.1 NeoForge 21.1.268 (не старый Forge 1.20.1)');
    check(!!factory && factory.mods.some((m) => m.slug === 'create-aeronautics' && !m.dep) && factory.mods.some((m) => m.slug === 'mekanism' && !m.dep), 'Завод под ключ: Create Aeronautics и Mekanism в корневых модах');
    check(!!factory && factory.mods.some((m) => m.slug === 'create' && !m.dep) && factory.mods.some((m) => m.slug === 'sable' && m.dep), 'Завод под ключ: Create и Sable (зависимость Aeronautics) на месте');
    check(!!factory && !factory.mods.some((m) => ['ae2', 'applied-energistics-2', 'thermal-expansion', 'thermal-foundation'].includes(m.slug)), 'Завод под ключ: нет заявленных, но отсутствующих AE2/Thermal Expansion');
    check(!!factory && /Aeronautics/.test(factory.description) && /Mekanism/.test(factory.description) && !/AE2|Thermal/.test(factory.description), 'Завод под ключ: описание честно упоминает Aeronautics и Mekanism');
    check(!!tech && /Aeronautics/.test(tech.description) && /Mekanism/.test(tech.description) && !/AE2|Thermal/.test(tech.description), 'Технокузница: описание честно упоминает Aeronautics и Mekanism');
    check(PRESETS.every((p) => { const text = [p.tagline, p.description].join(' '); if (/Applied Energistics|AE2|Thermal Expansion/i.test(text)) return p.mods.some((m) => ['ae2', 'applied-energistics-2', 'thermal-expansion', 'thermal-foundation'].includes(m.slug)); return true; }), 'В каталоге нет описаний с AE2/Thermal Expansion без самих модов');
    const creative2 = getPreset('creative-studio');
    check(!!creative2 && creative2.mods.some((m) => m.slug === 'litematica') && (creative2.mods.some((m) => m.slug === 'malilib')), 'Творческая мастерская: litematica обеспечена malilib');

    let modsShape = true;
    for (const p of PRESETS) {
      for (const m of p.mods) {
        if (m.source === 'curseforge') {
          if (!/^\d+$/.test(String(m.projectId || '')) || !/^\d+$/.test(String(m.fileId || '')) || !/\.jar$/.test(String(m.fileName || '')) || !/^https:\/\//.test(String(m.url || '')) || !/^[0-9a-f]{40}$/.test(String(m.sha1 || '')) || !(Number(m.size) > 0)) modsShape = false;
        } else {
          if (m.source !== undefined || !m.name || !/^[a-z0-9][a-z0-9_-]*$/.test(String(m.slug || '')) || m.projectId !== undefined || m.url !== undefined) modsShape = false;
        }
      }
    }
    check(modsShape, 'все записи модов корректны (Modrinth slug/name или прямой CurseForge-файл)');

    const cfEntries = [];
    for (const p of PRESETS) for (const m of p.mods) if (m.source === 'curseforge') cfEntries.push({ preset: p.id, mod: m });
    eq(cfEntries.length, 3, 'три проверенных CurseForge-мода в каталоге');
    eq(cfEntries.map((e) => e.preset).sort().join(','), 'family-coop,harvest-farm,hero-chronicle', 'CurseForge-мод JEI добавлен в три сборки');
    check(cfEntries.every((e) => e.mod.slug === 'jei' && String(e.mod.fileId) === '7014280' && String(e.mod.projectId) === '238222'), 'JEI: projectId 238222, fileId 7014280');
    check(cfEntries.every((e) => /^https:\/\/mediafilez\.forgecdn\.net\/files\/7014\/280\/jei-1\.21\.1-fabric-19\.24\.0\.317\.jar$/.test(e.mod.url)), 'JEI: прямая CDN-ссылка MediaFilez');
    check(cfEntries.every((e) => e.mod.sha1 === '17f9aee77fd120888219134e53049f4276d595f9' && e.mod.size === 1512834), 'JEI: контрольная сумма SHA-1 и размер');
    check(cfEntries.every((e) => { const p = getPreset(e.preset); return p.mcVersion === '1.21.1' && p.loader === 'fabric' && p.mods.filter((m) => m.source === 'curseforge').length === 1; }), 'JEI добавлен в сборки Fabric 1.21.1 по одному разу');

    const fps = getPreset('fps-boost');
    check(!!fps && fps.mods.some((m) => m.slug === 'sodium') && fps.mods.some((m) => m.slug === 'lithium'), 'Турбо FPS содержит Sodium и Lithium');
    const creative = getPreset('creative-studio');
    check(!!creative && creative.mods.some((m) => m.slug === 'worldedit') && creative.mods.some((m) => m.slug === 'litematica'), 'Творческая мастерская содержит WorldEdit и Litematica');
    check(getPreset('tech-works').loader === 'neoforge' && getPreset('tech-works').mods.some((m) => m.slug === 'mekanism'), 'Технокузница: NeoForge и Mekanism');
    check(getPreset('golden-classic').loader === 'forge' && getPreset('golden-classic').mcVersion === '1.20.1', 'Золотая классика: Forge 1.20.1');
    check(getPreset('decor-studio').loader === 'quilt' && getPreset('decor-studio').loaderVersion.includes('beta'), 'Декор и уют: Quilt beta');
    eq(getPreset('fps-boost').category, 'Оптимизация', 'getPreset находит сборку по id');
    eq(getPreset('nope'), null, 'getPreset(неизвестный) = null');
    eq(getPreset(null), null, 'getPreset(null) = null');
    eq(getPreset(undefined), null, 'getPreset(undefined) = null');
    eq(presetModCount(fps), fps.mods.length, 'presetModCount считает моды сборки');
    eq(presetModCount(null), 0, 'presetModCount(null) = 0');
  });
}
