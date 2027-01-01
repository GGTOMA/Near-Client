// scripts/build-presets.mjs — собирает каталог готовых сборок (src/shared/presets.js),
// проверяя каждый мод через официальный API Modrinth (наличие файла под нужную
// версию Minecraft и загрузчик). Повторный запуск использует кэш .tmp/preset-cache.json.
//
// Запуск: node scripts/build-presets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extraRequiredDepsFor } from '../src/shared/mod-deps.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_FILE = path.join(ROOT, '.tmp', 'preset-cache.json');
const CF_FILE = path.join(ROOT, '.tmp', 'research', 'cf', 'cf-files.json');
const OUT_FILE = path.join(ROOT, 'src', 'shared', 'presets.js');
const REPORT_FILE = path.join(ROOT, '.tmp', 'preset-validation.json');
const API = 'https://api.modrinth.com/v2';
const UA = { 'user-agent': 'NearClient/1.0.0 (preset catalog builder)' };
const MIN_INTERVAL = 260;
let lastCall = 0;
const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) : {};
cache.projects = cache.projects || {};
cache.checks = cache.checks || {};
// Кэш полных списков версий (с dependencies) — чтобы пересборка каталога
// не делала сотни запросов и могла проверить замыкание зависимостей.
const AUDIT_FILE = path.join(ROOT, '.tmp', 'audit-data.json');
const audit = fs.existsSync(AUDIT_FILE) ? JSON.parse(fs.readFileSync(AUDIT_FILE, 'utf8')) : {};
audit.projects = audit.projects || {};
audit.versions = audit.versions || {};
const projectById = new Map();
for (const [k, v] of Object.entries(audit.projects)) if (v && (v.id || k)) projectById.set(String(v.id || k), v);
for (const v of Object.values(cache.projects)) if (v && v.id && !projectById.has(v.id)) projectById.set(v.id, v);
const fullVersions = new Map();
const DEP_ALIASES = { cC0JkO8i: 'TKB6INcv' }; // битый ID в ars-creo -> ars-nouveau
let calls = 0, slept = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function mrGet(pathname) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = lastCall + MIN_INTERVAL - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    calls++;
    let res;
    try { res = await fetch(API + pathname, { headers: UA }); }
    catch (e) { await sleep(1500); continue; }
    if (res.status === 429) {
      const reset = Number(res.headers.get('x-ratelimit-reset')) || 30;
      console.error('429 -> wait ' + reset + 's');
      await sleep((reset + 2) * 1000);
      continue;
    }
    if (res.status === 404) return null;
    if (!res.ok) { await sleep(1200); continue; }
    return res.json();
  }
  throw new Error('Modrinth request failed: ' + pathname);
}

const LOADERS = {
  '26.4.1': { fabric: '0.20.1', quilt: '0.31.0-beta.9', forge: '26.4.1-68.0.2', neoforge: '26.4.1.5-beta' },
  '1.21.11': { fabric: '0.20.1', quilt: '0.31.0-beta.9', forge: '1.21.11-61.2.6', neoforge: '21.11.48' },
  '1.21.1': { fabric: '0.20.1', quilt: '0.31.0-beta.9', forge: '1.21.1-52.1.22', neoforge: '21.1.268' },
  '1.20.1': { fabric: '0.20.1', quilt: '0.31.0-beta.9', forge: '1.20.1-47.4.32', neoforge: '1.20.1-47.1.106' }
};

function allowedLoaders(loader) {
  if (loader === 'quilt') return ['quilt', 'fabric'];
  if (loader === 'fabric') return ['fabric'];
  return [loader];
}
function compatibleVersions(versions, mc, loader) {
  const allow = allowedLoaders(loader);
  return (Array.isArray(versions) ? versions : []).filter((v) => {
    if (!v || !v.id || !Array.isArray(v.files) || !v.files.length) return false;
    const gvs = Array.isArray(v.game_versions) ? v.game_versions.map(String) : [];
    if (!gvs.includes(mc)) return false;
    const ls = Array.isArray(v.loaders) ? v.loaders.map((x) => String(x).toLowerCase()) : [];
    return ls.some((l) => allow.includes(l));
  });
}
function pickVersion(versions, mc, loader, preferVersionId) {
  const allow = allowedLoaders(loader);
  const rankType = (t) => (t === 'release' ? 3 : t === 'beta' ? 2 : t === 'alpha' ? 1 : 0);
  const date = (v) => { const t = Date.parse((v && v.date_published) || ''); return Number.isFinite(t) ? t : 0; };
  const list = compatibleVersions(versions, mc, loader);
  if (!list.length) return null;
  if (preferVersionId) {
    const preferred = list.find((v) => v.id === preferVersionId);
    if (preferred) return preferred;
  }
  const exact = (v) => (v.loaders || []).map((x) => String(x).toLowerCase()).includes(loader) ? 1 : 0;
  list.sort((a, b) => (exact(b) - exact(a)) || (rankType(b.version_type) - rankType(a.version_type)) || (date(b) - date(a)));
  return list[0];
}

function slimProject(data) {
  if (!data || !data.id) return null;
  return {
    id: data.id, slug: data.slug, title: data.title || data.slug, project_type: data.project_type,
    loaders: Array.isArray(data.loaders) ? data.loaders : [],
    game_versions: Array.isArray(data.game_versions) ? data.game_versions : [],
    description: data.description || '', icon_url: data.icon_url || null,
    downloads: Number(data.downloads) || 0, author: typeof data.author === 'string' ? data.author : ''
  };
}
function slimVersion(x) {
  return {
    id: x.id, project_id: x.project_id, version_number: x.version_number || x.name || '',
    version_type: x.version_type || '', date_published: x.date_published || '',
    game_versions: Array.isArray(x.game_versions) ? x.game_versions : [],
    loaders: Array.isArray(x.loaders) ? x.loaders : [],
    files: (Array.isArray(x.files) ? x.files : []).map((f) => ({ filename: f.filename, primary: !!f.primary })),
    dependencies: (Array.isArray(x.dependencies) ? x.dependencies : []).map((d) => ({
      project_id: d.project_id || null, version_id: d.version_id || null,
      dependency_type: String(d.dependency_type || '').toLowerCase()
    }))
  };
}

async function getProject(slug) {
  if (Object.prototype.hasOwnProperty.call(cache.projects, slug)) {
    const cached = cache.projects[slug];
    if (cached && cached.id && !projectById.has(cached.id)) projectById.set(cached.id, cached);
    return cached;
  }
  const data = await mrGet('/project/' + encodeURIComponent(slug));
  const slim = slimProject(data);
  cache.projects[slug] = slim;
  if (slim) {
    projectById.set(slim.id, slim);
    if (!audit.projects[slim.id]) audit.projects[slim.id] = slim;
  }
  return slim;
}

async function getProjectById(id) {
  const key = String(id);
  if (projectById.has(key)) return projectById.get(key);
  if (Object.prototype.hasOwnProperty.call(audit.projects, key)) {
    const p = audit.projects[key];
    projectById.set(key, p);
    return p;
  }
  const data = await mrGet('/project/' + encodeURIComponent(key));
  const slim = slimProject(data);
  audit.projects[key] = slim;
  projectById.set(key, slim);
  return slim;
}

async function getFullVersions(projectId) {
  const key = String(projectId);
  if (fullVersions.has(key)) return fullVersions.get(key);
  let list = audit.versions[key];
  if (!list) {
    const raw = await mrGet('/project/' + encodeURIComponent(key) + '/version');
    list = Array.isArray(raw) ? raw.map(slimVersion) : [];
    audit.versions[key] = list;
  }
  fullVersions.set(key, list);
  return list;
}

async function findProjectIdByVersion(versionId) {
  for (const [pid, list] of Object.entries(audit.versions)) {
    if (Array.isArray(list) && list.some((v) => v && v.id === versionId)) return pid;
  }
  const rv = await mrGet('/version/' + encodeURIComponent(versionId));
  return rv && rv.project_id ? String(rv.project_id) : null;
}

async function checkCompatible(slug, mc, loader) {
  const key = slug + '|' + mc + '|' + loader;
  if (Object.prototype.hasOwnProperty.call(cache.checks, key)) return cache.checks[key];
  const project = await getProject(slug);
  if (!project) { cache.checks[key] = null; return null; }
  const versions = await getFullVersions(project.id);
  const v = pickVersion(versions, mc, loader);
  const out = v ? {
    versionId: v.id, versionNumber: v.version_number || v.version_name || '',
    versionType: v.version_type || '', loaders: v.loaders || []
  } : null;
  cache.checks[key] = out;
  return out;
}

// Замыкание обязательных зависимостей для одного корневого мода.
// Уже выбранные в сборке проекты (globalIds) не дублируются и не проверяются заново.
// Возвращает { ok, rootVersion, deps:[{projectId, slug, title, versionId, from}], missing:[...] }.
// Политика: обязательная зависимость без совместимой версии/проекта (после алиасов)
// делает кандидата непригодным — сборка не должна ставиться с заведомо битым модом.
async function resolveCandidate(project, mc, loader, globalIds) {
  const versions = await getFullVersions(project.id);
  const rootVersion = pickVersion(versions, mc, loader);
  if (!rootVersion) return { ok: false, missing: [{ slug: project.slug, title: project.title, reason: 'no compatible version' }] };
  const deps = [];
  const missing = [];
  const visited = new Set([project.id]);
  const queue = [{ project, version: rootVersion, slug: project.slug || project.id }];
  while (queue.length) {
    const cur = queue.shift();
    // Часть модов объявляет обязательные зависимости только в jar, а на Modrinth
    // version.dependencies пуст (например, malum → lodestone). Добавляем проверенные
    // правила из src/shared/mod-deps.js, иначе сборка ставится с заведомо битым модом.
    const required = (cur.version.dependencies || []).slice();
    for (const ex of extraRequiredDepsFor({ slug: cur.slug, projectId: cur.project && cur.project.id })) {
      required.push({ dependency_type: 'required', project_id: ex.projectId, version_id: ex.versionId || '', extraDep: true });
    }
    for (const d of required) {
      if (String(d.dependency_type || '').toLowerCase() !== 'required') continue;
      let depId = d.project_id ? String(d.project_id) : '';
      const pinned = d.version_id ? String(d.version_id) : '';
      if (!depId && pinned) depId = (await findProjectIdByVersion(pinned)) || '';
      if (depId && Object.prototype.hasOwnProperty.call(DEP_ALIASES, depId)) {
        console.error('  алиас зависимости ' + depId + ' -> ' + DEP_ALIASES[depId] + ' (' + cur.slug + ')');
        depId = DEP_ALIASES[depId];
      }
      if (!depId) {
        missing.push({ slug: project.slug, title: project.title, reason: 'dependency without project id', from: cur.slug });
        continue;
      }
      if (globalIds.has(depId) || visited.has(depId)) continue;
      const depProject = await getProjectById(depId);
      if (!depProject) {
        missing.push({ slug: project.slug, title: project.title, reason: 'dependency project not found', depProjectId: depId, from: cur.slug });
        continue;
      }
      if (globalIds.has(depProject.id) || visited.has(depProject.id)) { visited.add(depProject.id); continue; }
      const depVersions = await getFullVersions(depProject.id);
      const depVersion = pickVersion(depVersions, mc, loader, pinned);
      if (!depVersion) {
        missing.push({ slug: depProject.slug || depId, title: depProject.title || depProject.slug || depId, reason: 'no compatible version', depProjectId: depProject.id, from: cur.slug });
        continue;
      }
      visited.add(depProject.id);
      const entry = {
        projectId: depProject.id, slug: depProject.slug || depId,
        title: depProject.title || depProject.slug || depId, versionId: depVersion.id, from: cur.slug
      };
      deps.push(entry);
      queue.push({ project: depProject, version: depVersion, slug: entry.slug });
    }
  }
  return { ok: missing.length === 0, rootVersion, deps, missing };
}

// ---------------------------------------------------------------------------
// Каталог: 20 сборок с разными назначениями (по 10–14 модов, Fabric API в комплекте).
// pool — приоритетный список кандидатов; берём первые подходящие (target штук).
// ---------------------------------------------------------------------------
const SPECS = [
  {
    id: 'fps-boost', title: 'Турбо FPS', category: 'Оптимизация', icon: 'Gauge', accent: '#2fb8a6',
    mcVersion: '26.4.1', loader: 'fabric', target: 12,
    tagline: 'Максимальная плавность без потери картинки',
    description: 'Sodium, Lithium, FerriteCore и ещё десяток проверенных оптимизаций: выше FPS, стабильнее кадровое время и меньше фризов даже на слабом железе.',
    pool: ['sodium', 'lithium', 'ferrite-core', 'sodium-extra', 'iris', 'immediatelyfast', 'entityculling', 'dynamic-fps', 'c2me-fabric', 'krypton', 'modernfix', 'moreculling', 'badoptimizations', 'clumps', 'scalablelux', 'debugify', 'threadtweak', 'reeses-sodium-options', 'sodium-options-api', 'noisium', 'packet-fixer', 'sodium-dynamic-lights', 'sodium-shadowy-path-blocks', 'better-block-entities', 'continuity', 'lambdynamiclights', 'sound-physics-remastered', 'not-enough-animations']
  },
  {
    id: 'creative-studio', title: 'Творческая мастерская', category: 'Креатив', icon: 'Palette', accent: '#e3a65c',
    mcVersion: '26.4.1', loader: 'fabric', target: 11,
    tagline: 'Стройте быстрее: схематики, WorldEdit и полёт камеры',
    description: 'Набор для строителей и творческих режимов: Litematica и Axiom для больших проектов, WorldEdit, ReplayMod и Flashback для съёмки, Tweakeroo и синхронизация построек.',
    pool: ['litematica', 'axiom', 'worldedit', 'iris', 'replaymod', 'flashback', 'malilib', 'tweakeroo', 'minihud', 'syncmatica', 'item-scroller', 'schematic-browser', 'building-gadgets', 'effortlessbuilding', 'builders-bag', 'worldeditcui', 'freecam', 'gamma-utils', 'fancymenu', 'techutils']
  },
  {
    id: 'adventure-call', title: 'Зов приключений', category: 'Приключение', icon: 'Compass', accent: '#4aa3d8',
    mcVersion: '26.4.1', loader: 'fabric', target: 12,
    tagline: 'Подземелья, руины и новые земли за каждым холмом',
    description: 'When Dungeons Arise, YUNG’s структуры и Dungeons and Taverns превращают обычный мир в книгу приключений, а Waystones и рюкзаки помогают не терять путь домой.',
    pool: ['yungs-api', 'yungs-better-dungeons', 'yungs-better-nether-fortresses', 'yungs-better-mineshafts', 'yungs-better-ocean-monuments', 'yungs-better-strongholds', 'yungs-bridges', 'when-dungeons-arise', 'dungeons-and-taverns', 'terralith', 'towns-and-towers', 'structory', 'moogs-voyager-structures', 'mes-moogs-end-structures', 'repurposed-structures-fabric', 'betterend', 'betternether', 'deeperdarker', 'l_enders-cataclysm', 'aquamirae', 'explorify', 'additional-structures', 'formations', 'formations-overworld', 'formations-nether', 'villages-and-pillages', 'nullscape', 'geophilic', 'natures-spirit', 'tectonic', 'waystones', 'travelersbackpack', 'lootr', 'natures-compass', 'xaeros-minimap', 'xaeros-world-map', 'incendium']
  },
  {
    id: 'server-toolkit', title: 'Серверный набор', category: 'Сервер', icon: 'Server', accent: '#5b9bd5',
    mcVersion: '26.4.1', loader: 'fabric', target: 10,
    tagline: 'Стабильный TPS и порядок на общем сервере',
    description: 'Серверные оптимизации и утилиты: Krypton и C2ME для сети и чанков, Chunky для предгенерации, Spark для диагностики, Carpet и антиспам-утилиты для честной игры.',
    pool: ['krypton', 'chunky', 'spark', 'c2me-fabric', 'lithium', 'ferrite-core', 'scalablelux', 'moreculling', 'packet-fixer', 'clumps', 'carpet', 'no-chat-reports', 'server-redirect', 'e4mc', 'modernfix', 'servercore', 'server-resource-pack-checker', 'fastserverpings', 'minimotd', 'better-moderation', 'alternate-current']
  },
  {
    id: 'smp-community', title: 'SMP: тёплый круг', category: 'SMP', icon: 'Users', accent: '#3fae7a',
    mcVersion: '26.4.1', loader: 'fabric', target: 12,
    tagline: 'Голос, метки и общие цели для дружного сервера',
    description: 'Всё, чтобы играть большой компанией: Simple Voice Chat и Plasmo Voice для общения, Jade и Xaero’s для ориентирования, Waystones, Open Parties and Claims и общие достижения.',
    pool: ['simple-voice-chat', 'jade', 'xaeros-minimap', 'xaeros-world-map', 'appleskin', 'mouse-tweaks', 'waystones', 'open-parties-and-claims', 'ping-wheel', 'emotecraft', 'chat-heads', 'presence-footsteps', 'sound-physics-remastered', 'plasmo-voice', 'e4mc', 'essentials', 'invite', 'shared-advancements', 'advancement-plaques', 'chunky', 'lootr', 'travelersbackpack']
  },
  {
    id: 'horror-night', title: 'Ночь страха', category: 'Хоррор', icon: 'Ghost', accent: '#b06a6a',
    mcVersion: '1.21.11', loader: 'fabric', target: 10,
    tagline: 'То, что прячется в тумане, уже рядом',
    description: 'Атмосферный хоррор для игры с друзьями или в одиночку: From The Fog, Cave Dweller, Mutant Monsters и другие существа, от которых хочется включить свет.',
    pool: ['from-the-fog', 'still-watching', 'mutant-monsters', 'server-side-horror', 'kenny', 'hollowsteve', 'corner-entity', 'mooseman', 'murk', 'darkfear', 'let_me_free.jar', 'the-archivist', 'echo-protocol', 'staticveil', 'hiki-the-unseen-horror', 'the-pentrahon', 'verity-dweller', 'schizo-cave-dweller', 'theritual', 'a-breach-happened', 'happy-boy-', 'sound-physics-remastered', 'ambientsounds', 'nyctophobia']
  },
  {
    id: 'tech-works', title: 'Технокузница', category: 'Технологии', icon: 'Factory', accent: '#d9a441',
    mcVersion: '1.21.1', loader: 'neoforge', target: 13,
    tagline: 'Create, Aeronautics и Mekanism: от шестерёнки до дирижабля',
    description: 'Инженерная песочница на NeoForge 1.21.1: Create и Create Aeronautics, Mekanism, Powah, Refined Storage и восемь аддонов Create — от первой шестерёнки до дирижабля и завода.',
    pool: ['create', 'create-aeronautics', 'mekanism', 'powah', 'refined-storage', 'createaddition', 'create-new-age', 'create-connected', 'create-diesel-generators', 'create-big-cannons', 'create-central-kitchen', 'create-jetpack', 'create-enchantment-industry', 'create-more-automation', 'create-encased', 'create-framed', 'create-steam-n-rails', 'create-slice-and-dice', 'create-copycats', 'create-design-decor', 'create-compactors', 'create-alloyed', 'create-machinery']
  },
  {
    id: 'arcane-academy', title: 'Академия магии', category: 'Магия', icon: 'Sparkles', accent: '#8f7fd6',
    mcVersion: '1.21.1', loader: 'neoforge', target: 11,
    tagline: 'Заклинания, алтари и запретные знания',
    description: 'Магическая сборка для исследования: Ars Nouveau, Iron’s Spellbooks, Botania, Apotheosis, Malum и Occultism. Стройте мастерскую, изучайте школы магии и создавайте собственные чары.',
    pool: ['ars-nouveau', 'irons-spells-n-spellbooks', 'irons-spellbooks', 'botania', 'curios', 'geckolib', 'patchouli', 'ars-elemental', 'ars-instrumentum', 'ars-additions', 'ars-creo', 'ars-technica', 'apotheosis', 'apothic-enchanting', 'malum', 'occultism', 'blood-magic', 'goety', 'eidolon', 'reliquary', 'enigmatic-legacy', 'enchantment-descriptions', 'easy-magic', 'hexcasting', 'psi', 'mana-and-artifice', 'wizards', 'spell-engine', 'irons-spells', 'ars-curios', 'mythic-charms', 'artifacts', 'accessories', 'relics', 'celestisynth', 'blazing-wands']
  },
  {
    id: 'blade-and-destiny', title: 'Клинок и судьба', category: 'RPG', icon: 'Swords', accent: '#d98b5f',
    mcVersion: '1.21.1', loader: 'neoforge', target: 11,
    tagline: 'Настоящие бои, классы и добыча с характером',
    description: 'Ролевая сборка: Better Combat и Simply Swords меняют ощущение боя, Mythic Metals и Aquamirae добавляют снаряжение, а уровень, профессии и деревья навыков превращают выживание в путь героя.',
    pool: ['better-combat', 'simply-swords', 'mythic-metals', 'spell-engine', 'runecraft', 'archers', 'expanded-combat', 'combat-roll', 'dodge', 'levelz', 'jobsplus', 'passive-skill-tree', 'puffish-skills', 'dawn-of-time', 'prominent', 'rarities', 'obscure-tooltips', 'effects', 'aquamirae', 'l_enders-cataclysm', 'gateways', 'gateways-to-eternity', 'scarlet-revelations', 'ichor', 'fabled-roots', 'weaponsexpanded', 'wizards-of-lua', 'astras-arcane-staffs', 'death-knight', 'paladins', 'mahoutsukai', 'rpg-loot', 'majruszs-difficulty', 'majrusz-library', 'irons-spells-n-spellbooks', 'curios']
  },
  {
    id: 'hero-chronicle', title: 'Летопись героя', category: 'Квесты', icon: 'ScrollText', accent: '#c9a35b',
    mcVersion: '1.21.1', loader: 'fabric', target: 10, cf: true,
    tagline: 'Квесты, награды и смысл каждому дню',
    description: 'Сборка для тех, кто любит цель: FTB Quests и Bountiful дают задания, FTB Teams и Chunks — уютный общий дом, а Waystones и карты не дадут потеряться на пути к награде.',
    pool: ['ftb-quests', 'bountiful', 'ftb-teams', 'ftb-chunks', 'ftb-library', 'ftb-essentials', 'advancement-plaques', 'better-advancements', 'hercules', 'simple-quests', 'better-quests', 'quest-book', 'daily-quests', 'puffish-skills', 'levelz', 'passive-skill-tree', 'xaeros-minimap', 'xaeros-world-map', 'waystones', 'appleskin', 'lootr', 'jade']
  },
  {
    id: 'distant-lands', title: 'Дальние земли', category: 'Исследование', icon: 'Map', accent: '#4fae9f',
    mcVersion: '26.4.1', loader: 'fabric', target: 12,
    tagline: 'Мир без края: биомы, структуры и горизонты',
    description: 'Terralith, Tectonic и Distant Horizons раскрывают масштаб мира, а YUNG’s структуры, When Dungeons Arise и Nature’s Compass превращают исследование в бесконечное путешествие.',
    pool: ['terralith', 'terrablender', 'tectonic', 'lithostitched', 'distant-horizons', 'xaeros-minimap', 'xaeros-world-map', 'natures-compass', 'waystones', 'travelersbackpack', 'yungs-api', 'yungs-better-dungeons', 'yungs-better-mineshafts', 'yungs-better-strongholds', 'when-dungeons-arise', 'dungeons-and-taverns', 'towns-and-towers', 'structory', 'structory-towers', 'moogs-voyager-structures', 'mes-moogs-end-structures', 'repurposed-structures-fabric', 'additional-structures', 'formations', 'formations-overworld', 'geophilic', 'natures-spirit', 'biomes-o-plenty', 'oh-the-biomes-weve-gone', 'nullscape', 'incendium', 'explorify', 'lootr', 'betterend', 'betternether', 'deeperdarker']
  },
  {
    id: 'arena-pvp', title: 'Арена PvP', category: 'PvP', icon: 'Crosshair', accent: '#d96b6b',
    mcVersion: '1.21.11', loader: 'fabric', target: 10,
    tagline: 'Чистые бои: точный удар, честный обзор',
    description: 'PvP-набор для арен и тренировок: индикаторы здоровья и брони, динамический прицел, счётчик тотемов, настройки боя и Better Combat с Simply Swords для зрелищных дуэлей.',
    pool: ['pvphitsound', 'pvptweak', 'combo-pvp', 'pvp-hitboxes', 'old-pvp-swords', 'dynamiccrosshair', 'sprint-reset', 'golden-days', 'shield-status', 'pvp-enhancements', 'better-combat', 'simply-swords', 'no-hurt-camera', 'hitbox-plus', 'crosshair', 'totemcounter', 'damage-tint', 'player-indicator', 'item-highlighter', 'ukus-armor-hud', 'armor-hud', 'inventory-hud', 'betterf3', 'mace-pvp', 'combat-plus', 'critical-strike', 'pvp-arena', 'eron4us-pvp-utils']
  },
  {
    id: 'decor-studio', title: 'Декор и уют', category: 'Декор', icon: 'Armchair', accent: '#c98f6b',
    mcVersion: '26.4.1', loader: 'quilt', target: 12,
    tagline: 'Мебель, блоки и детали для дома мечты',
    description: 'Сборка для декораторов на Quilt: Macaw’s и Cluttered, Handcrafted, Rechiseled, Chipped, Supplementaries и Quark. Тысячи новых блоков и предметов для интерьеров и фасадов.',
    pool: ['rechiseled', 'chipped', 'cluttered', 'handcrafted', 'another-furniture', 'exlines-furniture', 'skniros-furniture', 'polydecorations', 'stoneworks', 'macaws-furniture', 'macaws-roofs', 'macaws-bridges', 'macaws-doors', 'macaws-trapdoors', 'macaws-windows', 'macaws-fences-and-walls', 'macaws-lights', 'macaws-paths-and-pavings', 'mcw-furniture', 'mcw-roofs', 'mcw-bridges', 'mcw-doors', 'mcw-trapdoors', 'mcw-windows', 'mcw-fences', 'mcw-lights', 'mcw-paths', 'mcw-stairs', 'diagonal-fences', 'athena-ctm', 'continuity', 'fusion-connected-textures', 'beautify', 'beautify-refabricated', 'supplementaries', 'amendments', 'quark', 'framedblocks', 'simply-cozy', 'decocraft']
  },
  {
    id: 'one-life', title: 'Один шанс', category: 'Хардкор', icon: 'HeartPulse', accent: '#c75b6e',
    mcVersion: '1.21.11', loader: 'fabric', target: 10,
    tagline: 'Жизнь одна — и смерть имеет вес',
    description: 'Хардкорная сборка с ограниченными жизнями и возрождением: Hardcore Revival, Lives, First Aid, жажда и температура, суровые зимы и опасные ночи. Проверьте, на что способны.',
    pool: ['hardcore-revival', 'tough-as-nails', 'hardcore-lite', 'difficulty-lock', 'survivalist', 'universal-graves', 'better-respawn', 'notsohardcore', 'nine_lifes', 'hardcore-revive-plus', 'hardcorerevive', 'fake-hardcore', 'hardcore-plus-plus', 'half-heart-hardcore', 'hardcore-life-sharing', 'player-revive', 'down-but-not-out', 'totally-lit', 'granular-hunger', 'enhanced-mobs', 'creative-in-hardcore', 'beter-ultra-hardcore', 'revive-in-hardcore', 'ssoggysouls-for-hardcore']
  },
  {
    id: 'factory-floor', title: 'Завод под ключ', category: 'Автоматизация', icon: 'Workflow', accent: '#e0a458',
    mcVersion: '1.21.1', loader: 'neoforge', target: 11,
    tagline: 'Create, Aeronautics и Mekanism: завод, который летает',
    description: 'Заводская сборка на NeoForge 1.21.1: Create и Create Aeronautics, Mekanism и восемь аддонов Create. Автоматизируйте производство, стройте дирижабли и поднимайте заводы в небо.',
    pool: ['create', 'create-aeronautics', 'mekanism', 'createaddition', 'create-new-age', 'create-connected', 'create-diesel-generators', 'create-big-cannons', 'create-central-kitchen', 'create-jetpack', 'create-enchantment-industry', 'create-more-automation', 'create-encased', 'create-framed', 'create-steam-n-rails', 'create-slice-and-dice', 'create-copycats', 'create-design-decor', 'create-compactors', 'create-alloyed', 'create-machinery']
  },
  {
    id: 'harvest-farm', title: 'Урожайная ферма', category: 'Ферма', icon: 'Wheat', accent: '#79b356',
    mcVersion: '1.21.1', loader: 'fabric', target: 9, cf: true,
    tagline: 'Грядки, кухня и животные для уютной фермы',
    description: 'Сельская сборка: Farmer’s Delight с дополнениями, Croptopia и Cooking for Blockheads, загоны для животных и питомцы. Выращивайте, готовьте и обустраивайте ферму мечты.',
    pool: ['farmers-delight', 'farmers-delight-refabricated', 'croptopia', 'cooking-for-blockheads', 'farming-for-blockheads', 'storage-delight', 'more-delight', 'fruits-delight', 'veggies-delight', 'miners-delight', 'cultural-delights', 'rightclickharvest', 'tree-harvester', 'animalpens', 'wild-animals', 'carrybabyanimals', 'friends-and-foes', 'ecologics', 'critters-and-companions', 'adorable-hamster-pets', 'farmers-respite', 'delightful', 'chefs-delight', 'kaleidoscope-cookery', 'hearths', 'simply-cozy', 'brewery', 'bakery']
  },
  {
    id: 'family-coop', title: 'Для всей семьи', category: 'Семья', icon: 'Baby', accent: '#e09f6b',
    mcVersion: '1.21.1', loader: 'fabric', target: 10, cf: true,
    tagline: 'Добрые звери, общие приключения и никакой токсичности',
    description: 'Сборка для игры с детьми и близкими: Alex’s Mobs, Naturalist и питомцы делают мир живым, Ambience и Xaero’s помогают исследовать, а Waystones и Comforts — возвращаться домой.',
    pool: ['alexs-mobs', 'naturalist', 'adorable-hamster-pets', 'friends-and-foes', 'ecologics', 'critters-and-companions', 'wild-animals', 'animalpens', 'cobblemon', 'ambientsounds', 'sound-physics-remastered', 'presence-footsteps', 'xaeros-minimap', 'waystones', 'comforts', 'carry-on', 'jade', 'appleskin', 'cute-mob-models', 'pet-names', 'respawning-animals', 'carrybabyanimals', 'butterflies', 'fireflies', 'vanilla-fireflies', 'cute-animals', 'capybara', 'penguin', 'no-animal-tempt-delay', 'e4mc']
  },
  {
    id: 'cozy-evening', title: 'Тихий вечер', category: 'Уют', icon: 'Coffee', accent: '#c9a38b',
    mcVersion: '26.4.1', loader: 'fabric', target: 11,
    tagline: 'Мягкий свет, звуки природы и дом, где хочется остаться',
    description: 'Атмосферная сборка для неспешной игры: Ambience и Sound Physics для звука, Fallingleaves и Visuality для деталей, Supplementaries, Comforts и Handcrafted для уюта, Farmers Delight — для тёплого ужина.',
    pool: ['ambientsounds', 'sound-physics-remastered', 'presence-footsteps', 'falling-leaves', 'visuality', 'simply-cozy', 'comforts', 'handcrafted', 'supplementaries', 'amendments', 'beautify', 'beautify-refabricated', 'farmers-delight', 'farmers-delight-refabricated', 'storage-delight', 'hearths', 'cooking-for-blockheads', 'more-delight', 'expanded-delight', 'cultural-delights', 'ends-delight', 'oceans-delight', 'nethers-delight', 'bakery', 'brewery', 'farmers-respite', 'rightclickharvest', 'tree-harvester', 'carry-on', 'waystones', 'appleskin', 'jade', 'xaeros-minimap', 'lambdynamiclights', 'continuity', 'chat-heads']
  },
  {
    id: 'golden-classic', title: 'Золотая классика', category: 'Классика', icon: 'Landmark', accent: '#c2a35a',
    mcVersion: '1.20.1', loader: 'forge', target: 13,
    tagline: 'Forge 1.20.1 — эпоха, в которую играют до сих пор',
    description: 'Проверенная временем классика Forge: Ice and Fire, Alex’s Mobs, Biomes O’ Plenty, Quark, Supplementaries, YUNG’s структуры и Dungeons and Taverns. Тот самый Minecraft, только богаче.',
    pool: ['iceandfire', 'ice-and-fire', 'alexs-mobs', 'biomes-o-plenty', 'quark', 'supplementaries', 'farmers-delight', 'waystones', 'comforts', 'travelersbackpack', 'sophisticated-backpacks', 'jei', 'journeymap', 'chipped', 'rechiseled', 'handcrafted', 'better-combat', 'simply-swords', 'yungs-api', 'yungs-better-dungeons', 'yungs-better-mineshafts', 'yungs-better-strongholds', 'terralith', 'dungeons-and-taverns', 'when-dungeons-arise', 'lootr', 'toms-storage', 'functional-storage', 'mekanism', 'thermal-expansion', 'powah', 'refined-storage', 'applied-energistics-2', 'ars-nouveau', 'botania', 'irons-spells-n-spellbooks', 'curios', 'geckolib', 'patchouli', 'betterend', 'betternether', 'ambientsounds', 'sound-physics-remastered', 'xaeros-minimap', 'xaeros-world-map', 'natures-compass', 'distant-horizons', 'tectonic', 'terrablender', 'structory', 'towns-and-towers', 'moogs-voyager-structures', 'incendium', 'nullscape']
  },
  {
    id: 'vanilla-plus', title: 'Ванильный плюс', category: 'Ваниль+', icon: 'Star', accent: '#52b3c9',
    mcVersion: '26.4.1', loader: 'fabric', target: 13,
    tagline: 'Тот же Minecraft — просто удобнее и красивее',
    description: 'Бережное улучшение ванилы: Jade и AppleSkin, Mouse Tweaks, Supplementaries, Quark, Comforts, Waystones и лёгкие визуальные штрихи. Ничего лишнего, только качество жизни.',
    pool: ['jade', 'appleskin', 'mouse-tweaks', 'supplementaries', 'amendments', 'waystones', 'comforts', 'carry-on', 'rightclickharvest', 'tree-harvester', 'inventory-profiles-next', 'controlling', 'searchables', 'better-advancements', 'enchantment-descriptions', 'easy-anvils', 'easier-villager-trading', 'vanilla-refresh', 'quark', 'zeta', 'charm', 'visuality', 'falling-leaves', 'ambient-environment', 'presence-footsteps', 'lambdynamiclights', 'continuity', 'better-block-entities', 'pick-up-notifier', 'durability-tooltip', 'shulkerboxtooltip', 'trashslot', 'crafting-tweaks', 'easy-magic', 'enchanting-infuser', 'almanac', 'betterf3', 'chat-heads', 'no-chat-reports', 'e4mc', 'ping-wheel', 'travelersbackpack', 'sophisticated-backpacks', 'sophisticated-core', 'lootr', 'natures-compass']
  }
];

function cfExtras() {
  if (!fs.existsSync(CF_FILE)) return {};
  let list = [];
  try { list = JSON.parse(fs.readFileSync(CF_FILE, 'utf8')); } catch { return {}; }
  const out = {};
  const jei = list.find((x) => x && x.slug === 'jei' && x.url && x.fileName && x.verified !== false);
  if (!jei) return out;
  const entry = {
    source: 'curseforge', slug: jei.slug, name: jei.name || 'Just Enough Items (JEI)',
    projectId: jei.projectId, fileId: jei.fileId, fileName: jei.fileName, url: jei.url,
    size: jei.size == null ? undefined : Number(jei.size), sha1: jei.sha1 || undefined
  };
  for (const spec of SPECS) if (spec.cf) out[spec.id] = [Object.assign({}, entry)];
  return out;
}

async function main() {
  const extras = cfExtras();
  const presets = [];
  const report = { builtAt: new Date().toISOString(), presets: [] };
  for (const spec of SPECS) {
    const allow = allowedLoaders(spec.loader);
    const roots = [];
    const deps = [];
    const byId = new Map();
    const bySlug = new Map();
    const rejected = [];
    const cf = extras[spec.id] || [];
    const pushRoot = (entry) => { roots.push(entry); byId.set(String(entry.projectId), entry); bySlug.set(entry.slug, entry); };
    const promote = (entry) => {
      if (!entry || !entry.dep) return false;
      delete entry.dep;
      delete entry.dependencyOf;
      const di = deps.indexOf(entry);
      if (di >= 0) deps.splice(di, 1);
      roots.push(entry);
      return true;
    };
    const addDeps = (list) => {
      for (const d of list) {
        if (byId.has(String(d.projectId)) || bySlug.has(d.slug)) continue;
        const depEntry = { slug: d.slug, name: d.title || d.slug, dep: true, dependencyOf: d.from, projectId: d.projectId };
        deps.push(depEntry);
        byId.set(String(d.projectId), depEntry);
        bySlug.set(depEntry.slug, depEntry);
      }
    };
    for (const c of cf) {
      const entry = { slug: c.slug, name: c.name, source: 'curseforge', projectId: String(c.projectId), fileId: String(c.fileId), fileName: c.fileName, url: c.url, size: c.size, sha1: c.sha1 };
      pushRoot(entry);
    }
    const tried = new Set();
    for (const slug of spec.pool) {
      if (roots.length >= spec.target) break;
      if (tried.has(slug)) continue;
      tried.add(slug);
      const existing = bySlug.get(slug);
      if (existing) {
        if (existing.dep) promote(existing);
        continue;
      }
      let project;
      try { project = await getProject(slug); } catch (e) { rejected.push({ slug, reason: 'fetch: ' + e.message }); continue; }
      if (!project) { rejected.push({ slug, reason: '404' }); continue; }
      if (project.project_type !== 'mod') { rejected.push({ slug, reason: 'not a mod' }); continue; }
      if (!project.game_versions.includes(spec.mcVersion)) { rejected.push({ slug, reason: 'no mc ' + spec.mcVersion }); continue; }
      if (!project.loaders.some((l) => allow.includes(l))) { rejected.push({ slug, reason: 'no loader ' + spec.loader }); continue; }
      const existingById = byId.get(String(project.id));
      if (existingById) {
        if (existingById.dep) promote(existingById);
        else rejected.push({ slug, reason: 'duplicate project' });
        continue;
      }
      let closure;
      try { closure = await resolveCandidate(project, spec.mcVersion, spec.loader, new Set(byId.keys())); }
      catch (e) { rejected.push({ slug, reason: 'closure fetch: ' + e.message }); continue; }
      if (!closure.ok) {
        rejected.push({ slug, reason: 'closure', missing: closure.missing });
        console.error(spec.id + ': кандидат ' + slug + ' отклонён — ' + closure.missing.map((x) => (x.depProjectId || x.slug) + ': ' + x.reason + (x.from ? ' (нужен ' + x.from + ')' : '')).join('; '));
        continue;
      }
      const rootEntry = { slug: project.slug || slug, name: project.title || slug, projectId: project.id };
      pushRoot(rootEntry);
      if (project.slug && project.slug !== slug) bySlug.set(slug, rootEntry);
      addDeps(closure.deps);
    }
    // Fabric API обязателен для Fabric/Quilt-сборок; если он уже пришёл зависимостью — поднимаем в корни.
    if (spec.loader === 'fabric' || spec.loader === 'quilt') {
      try {
        const p = await getProject('fabric-api');
        if (!p) console.error(spec.id + ': Fabric API недоступен');
        else {
          const existing = byId.get(String(p.id)) || bySlug.get('fabric-api');
          if (existing) {
            if (existing.dep) promote(existing);
          } else {
            const closure = await resolveCandidate(p, spec.mcVersion, spec.loader, new Set(byId.keys()));
            if (!closure.ok) console.error(spec.id + ': Fabric API — ' + closure.missing.map((x) => x.reason).join('; '));
            else {
              const rootEntry = { slug: p.slug || 'fabric-api', name: p.title || 'Fabric API', projectId: p.id };
              pushRoot(rootEntry);
              addDeps(closure.deps);
            }
          }
        }
      } catch (e) { console.error(spec.id + ': Fabric API — ошибка ' + e.message); }
    }
    // Сборка итогового списка: сначала корни (CF, выбранные моды, Fabric API), затем зависимости.
    // Служебный projectId в presets.js не пишем — он нужен только для дедупликации при сборке.
    const mods = [];
    const seen = new Set();
    for (const e of roots) {
      if (seen.has(e.slug)) continue;
      seen.add(e.slug);
      if (e.source === 'curseforge') mods.push(Object.assign({}, e));
      else mods.push({ slug: e.slug, name: e.name });
    }
    for (const e of deps) {
      if (seen.has(e.slug)) continue;
      seen.add(e.slug);
      mods.push({ slug: e.slug, name: e.name, dep: true, dependencyOf: e.dependencyOf });
    }
    const rootCount = roots.length;
    if (rootCount < spec.target) console.error(spec.id + ': не хватает ' + (spec.target - rootCount) + ' модов (target ' + spec.target + ', есть ' + rootCount + ')');
    const preset = {
      id: spec.id, title: spec.title, category: spec.category, tagline: spec.tagline, description: spec.description,
      mcVersion: spec.mcVersion, loader: spec.loader, loaderVersion: LOADERS[spec.mcVersion][spec.loader],
      accent: spec.accent, icon: spec.icon, mods
    };
    presets.push(preset);
    report.presets.push({
      id: preset.id, mcVersion: preset.mcVersion, loader: preset.loader, loaderVersion: preset.loaderVersion,
      rootCount, depCount: deps.length, modCount: mods.length,
      mods: mods.map((m) => ({ slug: m.slug, name: m.name, source: m.source || 'modrinth', dep: !!m.dep })),
      rejected
    });
    console.log(preset.id + ': ' + mods.length + ' модов = ' + rootCount + ' корней + ' + deps.length + ' зависимостей (' + mods.filter((m) => m.source === 'curseforge').length + ' CF), ' + preset.mcVersion + ' ' + preset.loader + ' ' + preset.loaderVersion);
    if (calls % 40 === 0) { fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf8'); }
  }
  const categories = [];
  for (const p of presets) if (!categories.includes(p.category)) categories.push(p.category);
  const iso = new Date().toISOString().slice(0, 10);
  const data = JSON.stringify(presets, null, 2);
  const header = '// ВНИМАНИЕ: файл сгенерирован скриптом scripts/build-presets.mjs (' + iso + ').\n' +
    '// Каталог проверен через API Modrinth: у каждого мода есть файл под указанные\n' +
    '// версию Minecraft и загрузчик, а обязательные зависимости (dep: true) включены\n' +
    '// в список и ставятся вместе со сборкой. Для сборок с CurseForge-модами\n' +
    '// используются проверенные прямые CDN-ссылки (скачивание без API-ключа).\n' +
    '// Правки вручную будут перезаписаны — меняйте SPECS в скрипте и пересобирайте.\n\n';
  const src = header +
    'export const PRESETS = ' + data + ';\n\n' +
    'export const PRESET_CATEGORIES = ' + JSON.stringify(categories) + ';\n\n' +
    'export function getPreset(id) {\n' +
    '  const key = String(id == null ? \'\' : id);\n' +
    '  return PRESETS.find((p) => p.id === key) || null;\n' +
    '}\n\n' +
    'export function presetModCount(preset) {\n' +
    '  return preset && Array.isArray(preset.mods) ? preset.mods.length : 0;\n' +
    '}\n\n' +
    'export default PRESETS;\n';
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, src, 'utf8');
  fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2), 'utf8');
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf8');
  fs.writeFileSync(AUDIT_FILE, JSON.stringify(audit), 'utf8');
  console.log('Готово: ' + presets.length + ' сборок, ' + presets.reduce((s, p) => s + p.mods.length, 0) + ' модов, запросов ' + calls);
  const bad = presets.filter((p) => p.mods.length < 8);
  if (bad.length) console.error('Мало модов: ' + bad.map((p) => p.id + '=' + p.mods.length).join(', '));
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
