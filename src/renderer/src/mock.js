import { isMockActive, parseHash } from './utils.js';
import { getPreset } from '@shared/presets.js';

const ACTIVE = isMockActive();
const DAY = 86400000;
const clone = (v) => JSON.parse(JSON.stringify(v));
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const RELEASES = ['26.4.1', '26.4', '26.3', '26.2', '26.1', '1.21.11', '1.21.10', '1.21.9', '1.21.8', '1.21.7', '1.21.6', '1.21.5', '1.21.4', '1.21.3', '1.21.2', '1.21.1', '1.21', '1.20.6', '1.20.5', '1.20.4', '1.20.3', '1.20.2', '1.20.1', '1.20', '1.19.4', '1.19.3', '1.19.2', '1.19.1', '1.19', '1.18.2', '1.18.1', '1.18', '1.17.1', '1.17', '1.16.5', '1.16.4', '1.16.3', '1.16.2', '1.16.1', '1.16', '1.15.2', '1.15.1', '1.15', '1.14.4', '1.14.3', '1.14.2', '1.14.1', '1.14', '1.13.2', '1.13.1', '1.13', '1.12.2', '1.12.1', '1.12', '1.11.2', '1.11.1', '1.11', '1.10.2', '1.10.1', '1.10', '1.9.4', '1.9.3', '1.9.2', '1.9.1', '1.9', '1.8.9', '1.8.8', '1.8.7', '1.8.6', '1.8.5', '1.8.4', '1.8.3', '1.8.2', '1.8.1', '1.8', '1.7.10', '1.7.9', '1.7.8', '1.7.7', '1.7.6', '1.7.5', '1.7.4', '1.7.3', '1.7.2', '1.6.4', '1.6.2', '1.6.1', '1.6', '1.5.2', '1.5.1', '1.5', '1.4.7', '1.4.6', '1.4.5', '1.4.4', '1.4.2', '1.3.2', '1.3.1', '1.2.5', '1.2.4', '1.2.3', '1.2.2', '1.2.1', '1.1', '1.0'];
const SNAPSHOTS = ['26.4.1-rc1', '26.4.1-pre2', '26.4.1-pre1', '26w49a', '26w45a', '26.3-rc1', '26.3-pre3', '26.2-rc1', '26.2-pre2', '26.1-rc1', '26.1-pre1', '1.21.11-rc1', '1.21.10-pre2', '1.21.8-rc1', '1.21.4-pre1', '1.21.2-pre2', '1.21-rc1', '1.20.6-rc1', '1.20.5-pre2', '1.20.2-pre1', '1.20-rc1', '1.19.4-pre3', '1.19.3-pre2', '1.18.2-pre1', '1.17-rc2', '1.16.5-rc1', '1.15.2-pre2', '1.14.4-pre6', '1.13-pre5', '1.12-pre6', '1.11.2-pre1', '1.9.4-pre1', '1.8.8-pre1', '1.7.10-pre4'];
const OLD_BETA = ['b1.7.3', 'b1.6.6', 'b1.4_01', 'b1.2_01', 'b1.1_02', 'b1.0.2', 'b1.0'];
const OLD_ALPHA = ['a1.2.6', 'a1.2.5', 'a1.2.4', 'a1.2.3', 'a1.2.2', 'a1.1.2_01', 'a1.1.2', 'a1.0.17', 'a1.0.16', 'a1.0.15', 'a1.0.14', 'a1.0.13', 'a1.0.12', 'a1.0.11', 'a1.0.10', 'a1.0.9', 'a1.0.8', 'a1.0.7', 'a1.0.6', 'a1.0.5', 'a1.0.3', 'a1.0.1', 'a1.0'];

function buildVersions() {
  const start = Date.UTC(2026, 11, 16);
  const snaps = SNAPSHOTS.slice();
  const entries = [];
  RELEASES.forEach((id, i) => {
    const t = start - i * 55 * DAY;
    entries.push({ id, type: 'release', releaseTime: new Date(t).toISOString() });
    if (i % 3 === 0 && snaps.length) {
      entries.push({ id: snaps.shift(), type: 'snapshot', releaseTime: new Date(t - 20 * DAY).toISOString() });
    }
  });
  let t = start - RELEASES.length * 55 * DAY;
  OLD_BETA.forEach((id, i) => entries.push({ id, type: 'old_beta', releaseTime: new Date(t - (i + 1) * 22 * DAY).toISOString() }));
  t -= OLD_BETA.length * 22 * DAY + 60 * DAY;
  OLD_ALPHA.forEach((id, i) => entries.push({ id, type: 'old_alpha', releaseTime: new Date(t - (i + 1) * 24 * DAY).toISOString() }));
  return entries;
}

const VERSIONS = buildVersions();
const RELEASE_INDEX = new Map(RELEASES.map((id, i) => [id, i]));
const isReleaseAtLeast = (mc, base) => {
  const a = RELEASE_INDEX.get(mc);
  const b = RELEASE_INDEX.get(base);
  return a != null && b != null && a <= b;
};
const hashStr = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
const stableBadge = (label, rec) => ({ id: label, label, stable: !/beta/i.test(label), recommended: !!rec });

const FABRIC = ['0.20.1', '0.19.2', '0.18.4', '0.17.2', '0.16.14', '0.15.11', '0.14.24'];
const QUILT = ['0.31.0-beta.9', '0.30.0', '0.29.0', '0.28.0', '0.27.1', '0.26.4'];
const FORGE_SPECIAL = {
  '26.4.1': ['68.0.1', '67.0.1', '66.0.3'], '1.21.11': ['58.0.2', '58.0.0'], '1.21.8': ['56.0.4', '56.0.0'],
  '1.21.4': ['54.1.1', '54.0.12'], '1.21.1': ['52.0.28', '52.0.20', '51.0.33'], '1.20.6': ['50.1.12', '50.1.0'],
  '1.20.4': ['49.2.4', '49.1.0'], '1.20.2': ['48.1.0', '48.0.6'], '1.20.1': ['47.4.32', '47.4.0', '47.3.0', '47.2.0'],
  '1.19.4': ['45.3.0', '45.2.0'], '1.18.2': ['40.3.1', '40.2.0'], '1.16.5': ['36.2.42', '36.2.34'],
  '1.12.2': ['14.23.5.2860', '14.23.5.2859'], '1.8.9': ['11.15.1.2318', '11.15.0.1'], '1.7.10': ['10.13.4.1614', '10.13.3.1403'], '1.5.2': ['7.8.1.737', '7.8.0.1']
};
const NEO_SPECIAL = {
  '26.4.1': ['26.4.1.3-beta', '26.4.1.0-beta'], '1.21.11': ['21.11.2-beta', '21.11.0-beta'], '1.21.8': ['21.8.52', '21.8.47'],
  '1.21.4': ['21.4.121', '21.4.116'], '1.21.1': ['21.1.209', '21.1.200', '21.1.190'], '1.20.6': ['20.6.119', '20.6.112'],
  '1.20.4': ['20.4.237', '20.4.230'], '1.20.2': ['20.2.88', '20.2.86'], '1.21': ['21.0.167', '21.0.160']
};
function forgeVersions(mc) {
  let labels = FORGE_SPECIAL[mc];
  if (!labels) {
    const major = 38 + (hashStr(mc) % 8);
    labels = [major + '.1.4', major + '.1.0', major - 1 + '.2.0'];
  }
  return labels.map((label, i) => ({ id: mc + '-' + label, label, stable: true, recommended: i === 0 }));
}
function neoforgeVersions(mc) {
  let labels = NEO_SPECIAL[mc];
  if (!labels) {
    const parts = mc.split('.');
    const base = mc.startsWith('26.') ? mc : parts.slice(1).join('.');
    labels = [base + '.0-beta', base + '.0-beta.1'];
  }
  return labels.map((label, i) => ({ id: label, label, stable: !/beta/i.test(label), recommended: i === 0 }));
}
function loadersFor(mc) {
  const out = { fabric: [], quilt: [], forge: [], neoforge: [] };
  if (!RELEASE_INDEX.has(mc)) return out;
  if (isReleaseAtLeast(mc, '1.14')) out.fabric = FABRIC.map((v, i) => stableBadge(v, i === 0));
  if (isReleaseAtLeast(mc, '1.18.2')) out.quilt = QUILT.map((v, i) => stableBadge(v, i === 0));
  out.forge = forgeVersions(mc);
  if (isReleaseAtLeast(mc, '1.20.2')) out.neoforge = neoforgeVersions(mc);
  return out;
}

const MOCK_VERSIONS = { latest: { release: '26.4.1', snapshot: '26.4.1-rc1' }, versions: VERSIONS };
export const mockVersions = MOCK_VERSIONS;
const NOW = Date.now();
const QUERY = parseHash().params;
const EMPTY_MODE = QUERY.has('empty');
// quiet: no running task and no installing instance — for clean screenshots of static pages.
const QUIET_MODE = QUERY.has('quiet');
const LIVE_MODE = QUERY.has('live');
const CF_OFF = QUERY.has('cf-off') || QUERY.has('cfoff');

// Демо-выдача поиска модов для mock-режима (реальные запросы идут через main-процесс).
const MR_MODS = [
  { source: 'modrinth', slug: 'sodium', title: 'Sodium', author: 'CaffeineMC', description: 'Мощный рендер-движок: выше FPS и плавнее кадры без потери качества картинки.', downloads: 198400000, iconUrl: null, loaders: ['fabric', 'quilt'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_sodium', versionNumber: '0.8.6+mc26.4' },
  { source: 'modrinth', slug: 'lithium', title: 'Lithium', author: 'CaffeineMC', description: 'Оптимизация игровой логики и тиков сервера без изменения механик.', downloads: 112300000, iconUrl: null, loaders: ['fabric', 'quilt', 'neoforge'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_lithium', versionNumber: '0.16.2' },
  { source: 'modrinth', slug: 'iris', title: 'Iris Shaders', author: 'IrisShaders', description: 'Шейдеры и эффекты освещения для Sodium: закаты, вода и мягкие тени.', downloads: 84300000, iconUrl: null, loaders: ['fabric', 'quilt', 'neoforge'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_iris', versionNumber: '1.9.4' },
  { source: 'modrinth', slug: 'fabric-api', title: 'Fabric API', author: 'FabricMC', description: 'Базовые API и хуки, на которых держится большинство модов для Fabric и Quilt.', downloads: 420000000, iconUrl: null, loaders: ['fabric', 'quilt'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_fabric_api', versionNumber: '0.140.2+26.4.1' },
  { source: 'modrinth', slug: 'modmenu', title: 'Mod Menu', author: 'Prospector', description: 'Удобное меню со списком установленных модов и переходами к настройкам.', downloads: 156700000, iconUrl: null, loaders: ['fabric', 'quilt'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_modmenu', versionNumber: '17.0.0' },
  { source: 'modrinth', slug: 'create', title: 'Create', author: 'simibubi', description: 'Механизмы, шестерни, конвейеры и поезда: инженерная песочница в Minecraft.', downloads: 98700000, iconUrl: null, loaders: ['fabric', 'quilt', 'forge', 'neoforge'], mcVersions: ['1.21.11', '1.21.1', '1.20.1', '1.21.4'], versionId: 'mr_create', versionNumber: '6.0.9' },
  { source: 'modrinth', slug: 'farmers-delight', title: "Farmer's Delight", author: 'vectorwing', description: 'Новая кухня, грядки, урожай и десятки сытных блюд для уютной игры.', downloads: 64100000, iconUrl: null, loaders: ['fabric', 'quilt', 'forge', 'neoforge'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_fd', versionNumber: '1.3.2' },
  { source: 'modrinth', slug: 'jei', title: 'Just Enough Items (JEI)', author: 'mezz', description: 'Каталог всех предметов и рецептов: поиск, закладки и просмотр крафта.', downloads: 73900000, iconUrl: null, loaders: ['fabric', 'quilt', 'forge', 'neoforge'], mcVersions: ['1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_jei', versionNumber: '19.24.0.317' },
  { source: 'modrinth', slug: 'waystones', title: 'Waystones', author: 'BlayTheNinth', description: 'Каменные столбы телепортации между исследованными точками мира.', downloads: 58200000, iconUrl: null, loaders: ['fabric', 'quilt', 'forge', 'neoforge'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_waystones', versionNumber: '21.1.7' },
  { source: 'modrinth', slug: 'travelers-backpack', title: "Traveler's Backpack", author: 'Tiviacz1337', description: 'Рюкзак путешественника с отдельными слотами, крафтом и зачарованиями.', downloads: 31200000, iconUrl: null, loaders: ['fabric', 'quilt', 'forge', 'neoforge'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_backpack', versionNumber: '10.1.3' },
  { source: 'modrinth', slug: 'xaeros-minimap', title: "Xaero's Minimap", author: 'xaero96', description: 'Мини-карта, метки смерти и путевые точки в углу экрана.', downloads: 125900000, iconUrl: null, loaders: ['fabric', 'quilt', 'forge', 'neoforge'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_xaero', versionNumber: '25.3.1' },
  { source: 'modrinth', slug: 'distant-horizons', title: 'Distant Horizons', author: 'jeseibel', description: 'Детализированные далёкие горизонты на основе LOD-технологии.', downloads: 48700000, iconUrl: null, loaders: ['fabric', 'quilt', 'forge', 'neoforge'], mcVersions: ['26.4.1', '1.21.11', '1.21.1', '1.20.1'], versionId: 'mr_dh', versionNumber: '2.3.4-b' }
];
const CF_MODS = [
  { source: 'curseforge', slug: 'jei', title: 'Just Enough Items (JEI)', author: 'mezz', description: 'Просмотр рецептов и предметов: незаменимый справочник для любой сборки.', downloads: 412000000, iconUrl: null, loaders: ['fabric', 'quilt', 'forge', 'neoforge'], mcVersions: ['1.21.1', '1.21.11', '1.20.1', '1.21.4'], versionId: 'cf_jei', versionNumber: '19.24.0.317' },
  { source: 'curseforge', slug: 'create', title: 'Create', author: 'simibubi', description: 'Механизмы, шестерни, конвейеры и поезда: инженерная песочница в Minecraft.', downloads: 152000000, iconUrl: null, loaders: ['forge', 'neoforge', 'fabric'], mcVersions: ['1.21.1', '1.21.11', '1.20.1', '1.21.4'], versionId: 'cf_create', versionNumber: '6.0.9' },
  { source: 'curseforge', slug: 'farmers-delight', title: "Farmer's Delight", author: 'vectorwing', description: 'Кухня, грядки и десятки блюд: уютная фермерская жизнь.', downloads: 89200000, iconUrl: null, loaders: ['forge', 'neoforge', 'fabric'], mcVersions: ['1.21.1', '1.20.1', '26.4.1'], versionId: 'cf_fd', versionNumber: '1.3.2' },
  { source: 'curseforge', slug: 'waystones', title: 'Waystones', author: 'BlayTheNinth', description: 'Телепортация между каменными столбами-вайстоунами.', downloads: 76000000, iconUrl: null, loaders: ['forge', 'neoforge', 'fabric'], mcVersions: ['1.21.1', '1.20.1', '26.4.1'], versionId: 'cf_waystones', versionNumber: '21.1.7' },
  { source: 'curseforge', slug: 'journeymap', title: 'JourneyMap', author: 'techbrew', description: 'Подробная карта мира в реальном времени и на весь экран.', downloads: 118000000, iconUrl: null, loaders: ['forge', 'neoforge', 'fabric'], mcVersions: ['1.21.1', '1.20.1', '1.21.11'], versionId: 'cf_journeymap', versionNumber: '6.0.0' },
  { source: 'curseforge', slug: 'appleskin', title: 'AppleSkin', author: 'squeek502', description: 'Показывает сытость и насыщение от еды прямо в интерфейсе.', downloads: 64000000, iconUrl: null, loaders: ['forge', 'neoforge', 'fabric'], mcVersions: ['1.21.1', '1.20.1', '26.4.1'], versionId: 'cf_appleskin', versionNumber: '3.0.6' },
  { source: 'curseforge', slug: 'quark', title: 'Quark', author: 'Vazkii', description: 'Сотни небольших улучшений ванильной игры в одном модульном моде.', downloads: 52000000, iconUrl: null, loaders: ['forge', 'neoforge', 'fabric'], mcVersions: ['1.21.1', '1.20.1', '1.21.11'], versionId: 'cf_quark', versionNumber: '4.1-482' },
  { source: 'curseforge', slug: 'xaeros-minimap', title: "Xaero's Minimap", author: 'xaero96', description: 'Мини-карта, метки смерти и путевые точки.', downloads: 98000000, iconUrl: null, loaders: ['forge', 'neoforge', 'fabric'], mcVersions: ['1.21.1', '1.20.1', '26.4.1'], versionId: 'cf_xaero', versionNumber: '25.3.1' }
];


function makeInstance(o) {
  return Object.assign({
    id: 'inst_' + Math.random().toString(36).slice(2, 10), name: 'Сборка', mcVersion: '26.4.1',
    loader: 'vanilla', loaderVersion: null, versionId: '26.4.1', installed: true, installing: false,
    createdAt: NOW, lastPlayed: null, color: '#34d399',
    presetId: null, presetTitle: '', presetCategory: null, mods: [], modsInstalled: null, modWarnings: [], userMods: []
  }, o);
}

const FPS_PRESET = getPreset('fps-boost');
const FACTORY_PRESET = getPreset('factory-floor');
const presetMods = (p) => p.mods.map((m) => ({ source: m.source === 'curseforge' ? 'curseforge' : 'modrinth', slug: m.slug, name: m.name, title: m.name }));
const INSTANCES = EMPTY_MODE ? [] : [
  makeInstance({ id: 'inst_fabric_2641', name: 'Fabric 26.4.1', mcVersion: '26.4.1', loader: 'fabric', loaderVersion: '0.20.1', versionId: 'fabric-26.4.1-0.20.1', installed: true, lastPlayed: NOW - 3 * 3600000, createdAt: NOW - 12 * DAY, color: '#e8c39e', presetId: FPS_PRESET.id, presetTitle: FPS_PRESET.title, presetCategory: FPS_PRESET.category, mods: presetMods(FPS_PRESET), modsInstalled: FPS_PRESET.mods.length, modWarnings: [], userMods: [] }),
  makeInstance({ id: 'inst_vanilla_1211', name: 'Ванилла 1.21.1', mcVersion: '1.21.1', loader: 'vanilla', loaderVersion: null, versionId: '1.21.1', installed: true, lastPlayed: NOW - 2 * DAY, createdAt: NOW - 20 * DAY, color: '#34d399', presetId: null, presetTitle: '', presetCategory: null, mods: [], modsInstalled: null, modWarnings: [], userMods: [] }),
  makeInstance({ id: 'inst_forge_1201', name: 'Forge 1.20.1', mcVersion: '1.20.1', loader: 'forge', loaderVersion: '47.4.32', versionId: 'forge-1.20.1-47.4.32', installed: false, installing: !QUIET_MODE, lastPlayed: null, createdAt: NOW - 600000, color: '#f59e0b', presetId: FACTORY_PRESET.id, presetTitle: FACTORY_PRESET.title, presetCategory: FACTORY_PRESET.category, mods: presetMods(FACTORY_PRESET), modsInstalled: null, modWarnings: [], userMods: [] })
];
const TASKS = (EMPTY_MODE || QUIET_MODE) ? [] : [{
  id: 'task_forge_1201', kind: 'install', title: 'Установка Forge 1.20.1', subtitle: 'Forge 47.4.32 · Minecraft 1.20.1',
  instanceId: 'inst_forge_1201', status: 'running', stage: 'Загрузка библиотек',
  progress: { current: 62, total: 100, bytes: 198 * 1048576, totalBytes: 320 * 1048576 },
  startedAt: NOW - 42000
}];
const ACCOUNTS = EMPTY_MODE ? [] : [{ id: 'acc_steve', name: 'Steve', uuid: '00000000-0000-3000-8000-000000000001', type: 'offline', createdAt: NOW - 30 * DAY }];
const SETTINGS = { ramMb: 4096, javaPath: '', autoDownloadJava: true, jvmArgs: '', fullscreen: false, windowWidth: 1280, windowHeight: 720, closeOnPlay: false, curseforgeApiKey: CF_OFF ? '' : 'nc_demo_key_local' };

export const mockInitialState = {
  ready: true, appVersion: '1.0.0', dataDir: 'C:\\Users\\Steve\\AppData\\Roaming\\NearClient', platform: 'win32',
  settings: SETTINGS, accounts: ACCOUNTS, selectedAccountId: ACCOUNTS.length ? ACCOUNTS[0].id : null,
  instances: INSTANCES, tasks: TASKS, running: null, latest: { release: '26.4.1', snapshot: '26.4.1-rc1' },
  integrations: { curseforge: { configured: !CF_OFF, keyFromEnv: false } }
};

let state = clone(mockInitialState);
if (LIVE_MODE && !EMPTY_MODE) {
  state.running = { instanceId: 'inst_fabric_2641', startedAt: NOW - 96000 };
  const inst = state.instances.find((i) => i.id === 'inst_fabric_2641');
  if (inst) inst.lastPlayed = NOW - 96000;
  // Store starts from mockInitialState (not the live state clone), so mirror the seeded run state there too.
  mockInitialState.running = state.running;
  mockInitialState.instances = state.instances;
}
const listeners = new Set();
function emit(ev) { for (const l of [...listeners]) { try { l(clone(ev)); } catch (e) { /* ignore */ } } }
function emitState() { emit({ type: 'state', state }); }
function emitToast(level, message) { emit({ type: 'toast', level, message }); }
if (LIVE_MODE && !EMPTY_MODE) {
  const LIVE_LINES = [
    '[Render thread/INFO]: Saving and pausing game...',
    '[Server thread/INFO]: Steve moved too quickly! -1.2, 0.0, 0.9',
    '[Render thread/INFO]: Saved the game',
    '[Server thread/INFO]: Steve has made the advancement [Stone Age]',
    '[Render thread/WARN]: Can\'t keep up! Is the server overloaded? Running 2140ms or 42 ticks behind',
    '[Render thread/INFO]: [System] [CHAT] Добро пожаловать на сервер!',
    '[Server thread/INFO]: Steve joined the game',
    '[Render thread/INFO]: Loaded 14 advancements',
    '[Server thread/INFO]: <Steve> привет!',
    '[Render thread/INFO]: OpenGL debug: 0 errors, 0 warnings',
    '[Server thread/INFO]: Steve respawned',
    '[Render thread/INFO]: Saving and pausing game...',
    '[Render thread/INFO]: Saved the game'
  ];
  let li = 0;
  const clock = () => {
    const d = new Date();
    return '[' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0') + ']';
  };
  setTimeout(() => {
    const push = () => {
      const line = clock() + ' ' + LIVE_LINES[li % LIVE_LINES.length];
      li += 1;
      emit({ type: 'game-log', instanceId: 'inst_fabric_2641', line });
    };
    push();
    setInterval(push, 1600);
  }, 900);
}
const findInst = (id) => state.instances.find((i) => i.id === id);
const findTask = (id) => state.tasks.find((t) => t.id === id);
const STAGES = [[0, 'Подготовка файлов'], [10, 'Загрузка ванильной версии'], [38, 'Загрузка библиотек'], [70, 'Загрузка ассетов'], [92, 'Проверка и распаковка'], [99, 'Почти готово']];
const stageFor = (p) => { let s = STAGES[0][1]; for (const [min, name] of STAGES) if (p >= min) s = name; return s; };

function startInstall(instanceId, taskId) {
  if (!ACTIVE) return;
  const inst = findInst(instanceId);
  const total = 320 * 1048576;
  const timer = setInterval(() => {
    const task = findTask(taskId);
    if (!task || task.status !== 'running' || !findInst(instanceId)) { clearInterval(timer); return; }
    const p = Math.min(100, task.progress.current + 4 + (task.progress.current % 3));
    task.stage = stageFor(p);
    task.progress.current = p;
    task.progress.bytes = Math.round((task.progress.totalBytes || total) * (p / 100));
    if (p >= 100) {
      clearInterval(timer);
      task.status = 'done'; task.finishedAt = Date.now(); task.stage = 'Готово';
      if (inst) {
        inst.installed = true; inst.installing = false;
        if (Array.isArray(inst.mods) && inst.mods.length) inst.modsInstalled = inst.mods.length;
      }
      emitState();
      emitToast('success', 'Установка завершена: ' + (inst ? inst.name : 'сборка'));
    } else emitState();
  }, 750);
}
if (ACTIVE && !EMPTY_MODE) {
  for (const t of state.tasks) if (t.status === 'running' && t.kind === 'install' && t.instanceId) startInstall(t.instanceId, t.id);
}

const nextId = (p) => p + '_' + Math.random().toString(36).slice(2, 10);

export const mockBridge = {
  platform: 'win32',
  _versions: MOCK_VERSIONS,
  versions: {
    async list() { await delay(40); return clone(MOCK_VERSIONS); },
    async loaders(mcVersion) { await delay(150); return clone(loadersFor(mcVersion)); }
  },
  instances: {
    async create(opts) {
      await delay(140);
      const preset = opts.presetId ? getPreset(opts.presetId) : null;
      const mcVersion = preset ? preset.mcVersion : opts.mcVersion;
      const loader = (preset ? preset.loader : opts.loader) || 'vanilla';
      const lv = loader === 'vanilla' ? null : (preset ? preset.loaderVersion : (opts.loaderVersion || null));
      const label = loader === 'vanilla' ? 'Minecraft' : (loader === 'neoforge' ? 'NeoForge' : loader[0].toUpperCase() + loader.slice(1));
      const name = (opts.name || '').trim() || (preset ? preset.title : (loader === 'vanilla' ? 'Minecraft ' + mcVersion : label + ' ' + (lv || '') + ' · ' + mcVersion));
      const color = { vanilla: '#34d399', fabric: '#e8c39e', quilt: '#a78bfa', forge: '#f59e0b', neoforge: '#f97316' }[loader] || '#34d399';
      const mods = preset ? preset.mods.map((m) => ({ source: m.source === 'curseforge' ? 'curseforge' : 'modrinth', slug: m.slug, name: m.name, title: m.name })) : [];
      const inst = makeInstance({
        id: nextId('inst'), name, mcVersion, loader, loaderVersion: lv,
        versionId: loader === 'vanilla' ? mcVersion : loader + '-' + mcVersion + '-' + lv,
        installed: false, installing: true, createdAt: Date.now(), lastPlayed: null, color,
        presetId: preset ? preset.id : null, presetTitle: preset ? preset.title : '', presetCategory: preset ? preset.category : null,
        mods, modsInstalled: null, modWarnings: [], userMods: []
      });
      state.instances.unshift(inst);
      const task = {
        id: nextId('task'), kind: 'install',
        title: preset ? 'Установка сборки «' + name + '»' : 'Установка ' + name,
        subtitle: label + (lv ? ' ' + lv : '') + ' · Minecraft ' + mcVersion + (preset ? ' · модов: ' + mods.length : ''),
        instanceId: inst.id, status: 'running', stage: preset ? 'Подготовка сборки' : 'Подготовка файлов',
        progress: { current: 2, total: 100, bytes: 0, totalBytes: (preset ? 420 : 320) * 1048576 }, startedAt: Date.now()
      };
      state.tasks.unshift(task);
      emitState();
      startInstall(inst.id, task.id);
      return clone(inst);
    },
    async remove(id) {
      await delay(80);
      state.instances = state.instances.filter((i) => i.id !== id);
      state.tasks = state.tasks.filter((t) => t.instanceId !== id);
      if (state.running && state.running.instanceId === id) state.running = null;
      emitState();
    },
    async update(id, patch) {
      await delay(60);
      const inst = findInst(id);
      if (!inst) throw new Error('Сборка не найдена');
      if (patch && typeof patch.name === 'string' && patch.name.trim()) inst.name = patch.name.trim();
      emitState();
      return clone(inst);
    },
    async openFolder(id) { await delay(30); if (!findInst(id)) throw new Error('Сборка не найдена'); },
    async openModsFolder(id) { await delay(30); if (!findInst(id)) throw new Error('Сборка не найдена'); }
  },
  mods: {
    async search(opts = {}) {
      await delay(300);
      const source = String(opts.source || 'modrinth').toLowerCase() === 'curseforge' ? 'curseforge' : 'modrinth';
      if (source === 'curseforge' && !(state.integrations && state.integrations.curseforge && state.integrations.curseforge.configured)) {
        const err = new Error('Для CurseForge нужен API-ключ. Добавьте его в Настройках → «Доступ к CurseForge» (получить ключ: console.curseforge.com).');
        err.code = 'CF_KEY_REQUIRED';
        throw err;
      }
      const q = String(opts.query || '').trim().toLowerCase();
      const mc = String(opts.mcVersion || '').trim();
      const loader = String(opts.loader || '').trim().toLowerCase();
      const list = source === 'curseforge' ? CF_MODS : MR_MODS;
      const matched = list.filter((m) => (!mc || m.mcVersions.includes(mc)) && (!loader || m.loaders.includes(loader)) && (!q || (m.title + ' ' + m.slug + ' ' + (m.author || '') + ' ' + m.description).toLowerCase().includes(q)));
      const limit = Math.max(1, Math.min(30, Number(opts.limit) || 18));
      const offset = Math.max(0, Number(opts.offset) || 0);
      return { source, total: matched.length, hits: clone(matched.slice(offset, offset + limit)).map((m) => ({ id: m.slug, projectId: m.slug, slug: m.slug, ...m, pageUrl: '' })), offset, limit };
    },
    async install(instanceId, mod) {
      await delay(260);
      const inst = findInst(instanceId);
      if (!inst) throw new Error('Сборка не найдена');
      if (inst.loader === 'vanilla') throw new Error('Нельзя установить мод в ванильную сборку — выберите сборку с загрузчиком (Fabric, Quilt, Forge или NeoForge)');
      const entry = {
        source: mod && mod.source === 'curseforge' ? 'curseforge' : 'modrinth',
        slug: String((mod && (mod.slug || mod.id)) || ''),
        title: String((mod && (mod.title || mod.name)) || 'Мод'),
        versionId: String((mod && mod.versionId) || ''),
        iconUrl: (mod && mod.iconUrl) || null
      };
      inst.userMods = Array.isArray(inst.userMods) ? inst.userMods : [];
      if (!inst.userMods.some((m) => m.slug === entry.slug && m.source === entry.source)) inst.userMods.push(entry);
      if (inst.installed) inst.modsInstalled = (Array.isArray(inst.mods) ? inst.mods.length : 0) + inst.userMods.length;
      emitState();
      emitToast('success', 'Мод «' + entry.title + '» установлен в «' + inst.name + '»');
      return { ok: true, instanceId, mod: entry, userMods: clone(inst.userMods) };
    }
  },
  async launch(instanceId) {
    await delay(260);
    const inst = findInst(instanceId);
    if (!inst) return { ok: false, error: 'Сборка не найдена' };
    if (!state.selectedAccountId) return { ok: false, error: 'Сначала добавьте аккаунт' };
    if (!inst.installed || inst.installing) return { ok: false, error: 'Сборка ещё не установлена' };
    if (state.running) return { ok: false, error: 'Игра уже запущена' };
    state.running = { instanceId, startedAt: Date.now() };
    inst.lastPlayed = Date.now();
    const t = { id: nextId('task'), kind: 'launch', title: 'Запуск ' + inst.name, subtitle: 'Minecraft ' + inst.mcVersion + ' · ' + inst.loader, instanceId, status: 'running', stage: 'Запуск игры', progress: { current: 0, total: 0, bytes: 0, totalBytes: 0 }, startedAt: Date.now() };
    state.tasks.unshift(t);
    emitState();
    if (ACTIVE) setTimeout(() => {
      const task = findTask(t.id);
      if (task && task.status === 'running') { task.status = 'done'; task.finishedAt = Date.now(); task.stage = 'Игра запущена'; emitState(); }
    }, 2600);
    return { ok: true };
  },
  async kill() {
    await delay(90);
    const running = state.running;
    state.running = null;
    for (const t of state.tasks) if (t.kind === 'launch' && t.status === 'running') { t.status = 'cancelled'; t.finishedAt = Date.now(); }
    if (running) { state.tasks = state.tasks.filter((t) => !(t.kind === 'launch' && t.status === 'cancelled')); }
    emitState();
  },
  settings: {
    async get() { await delay(20); return clone(state.settings); },
    async update(patch) {
      await delay(80);
      state.settings = Object.assign({}, state.settings, patch || {});
      state.integrations = {
        curseforge: {
          configured: !!String(state.settings.curseforgeApiKey || '').trim(),
          keyFromEnv: false
        }
      };
      emitState();
      return clone(state.settings);
    },
    async detectJava() {
      await delay(650);
      return [
        { path: 'C:\\Program Files\\Java\\jdk-21\\bin\\javaw.exe', major: 21, version: '21.0.4', source: 'Реестр' },
        { path: 'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.12\\bin\\javaw.exe', major: 17, version: '17.0.12', source: 'Автоопределение' },
        { path: 'C:\\Program Files\\Java\\jre1.8.0_411\\bin\\java.exe', major: 8, version: '1.8.0_411', source: 'JAVA_HOME' }
      ];
    },
    async pickDirectory() { await delay(120); return 'C:\\Users\\Steve\\AppData\\Roaming\\NearClient'; },
    async pickFile() { await delay(120); return 'C:\\Program Files\\Java\\jdk-21\\bin\\javaw.exe'; }
  },
  accounts: {
    async list() { await delay(20); return clone(state.accounts); },
    async add(name) {
      await delay(120);
      const n = String(name || '').trim();
      if (!/^[A-Za-z0-9_]{3,16}$/.test(n)) throw new Error('Никнейм: 3–16 символов, латиница, цифры и _');
      if (state.accounts.some((a) => a.name.toLowerCase() === n.toLowerCase())) throw new Error('Аккаунт с таким ником уже добавлен');
      const acc = { id: nextId('acc'), name: n, uuid: '00000000-0000-3000-8000-' + String(hashStr(n)).padStart(12, '0').slice(0, 12), type: 'offline', createdAt: Date.now() };
      state.accounts.push(acc);
      if (!state.selectedAccountId) state.selectedAccountId = acc.id;
      emitState();
      return clone(acc);
    },
    async remove(id) {
      await delay(80);
      state.accounts = state.accounts.filter((a) => a.id !== id);
      if (state.selectedAccountId === id) state.selectedAccountId = state.accounts.length ? state.accounts[0].id : null;
      emitState();
    },
    async select(id) {
      await delay(60);
      if (!state.accounts.some((a) => a.id === id)) throw new Error('Аккаунт не найден');
      state.selectedAccountId = id;
      emitState();
    }
  },
  tasks: {
    async list() { await delay(20); return clone(state.tasks); },
    async cancel(taskId) {
      await delay(60);
      const task = findTask(taskId);
      if (!task) throw new Error('Задача не найдена');
      if (task.status !== 'running') return;
      task.status = 'cancelled'; task.finishedAt = Date.now();
      if (task.kind === 'install' && task.instanceId) {
        const inst = findInst(task.instanceId);
        if (inst) { inst.installing = false; inst.installed = false; }
      }
      emitState();
      emitToast('info', 'Загрузка отменена');
    }
  },
  state: { async get() { await delay(30); return clone(state); } },
  logs: {
    async get(instanceId) {
      await delay(100);
      const inst = findInst(instanceId);
      const mc = inst ? inst.mcVersion : '26.4.1';
      const ld = inst && inst.loader !== 'vanilla' ? ' ' + inst.loader + ' ' + (inst.loaderVersion || '') : '';
      const ts = (s) => '[12:0' + (Math.floor(s / 60) % 10) + ':' + pad2(s % 60) + ']';
      const pad2 = (n) => String(n).padStart(2, '0');
      return [
        ts(1) + ' [main/INFO]: Loading Minecraft ' + mc + ld + ' on Windows 11',
        ts(2) + ' [main/INFO]: Java 21.0.4 (Microsoft) detected, 64-bit',
        ts(3) + ' [main/INFO]: Using 4096 MB of allocated RAM',
        ts(4) + ' [main/INFO]: Loading libraries: 47 files',
        ts(6) + ' [main/INFO]: Loading assets index: 26.4.1',
        ts(8) + ' [Worker-Main-1/INFO]: Checking resource packs',
        ts(9) + ' [main/INFO]: Setting user: ' + ((state.accounts[0] && state.accounts[0].name) || 'Steve'),
        ts(10) + ' [Render thread/INFO]: Backend library: LWJGL version 3.4.1',
        ts(11) + ' [Render thread/INFO]: OpenGL Vendor: NVIDIA Corporation',
        ts(11) + ' [Render thread/INFO]: OpenGL Renderer: NVIDIA GeForce RTX 4060',
        ts(12) + ' [Render thread/INFO]: Minecraft ' + mc + ' initialized',
        ts(13) + ' [Render thread/INFO]: Sound engine started',
        ts(14) + ' [Render thread/INFO]: Created: 1024x512x4 minecraft:textures/atlas/blocks.png',
        ts(15) + ' [Render thread/INFO]: Loaded 1280 recipes',
        ts(16) + ' [Render thread/INFO]: Connecting to title screen',
        ts(17) + ' [Render thread/INFO]: Narrator library for x64 successfully loaded',
        ts(18) + ' [Render thread/INFO]: Игра готова к работе'
      ];
    }
  },
  window: { minimize() {}, toggleMaximize() {}, close() {} },
  async openExternal() { await delay(10); },
  on(callback) { listeners.add(callback); return () => listeners.delete(callback); }
};

