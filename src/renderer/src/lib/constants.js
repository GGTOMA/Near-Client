// Static lookup tables shared across the renderer.

export const LOADER_ORDER = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'];

export const LOADERS = {
  vanilla: {
    id: 'vanilla',
    tabLabel: 'Vanilla',
    label: 'Ванилла',
    color: '#7fe08e',
    tileIcon: 'boxes',
    description: 'Чистая версия Minecraft без модов и загрузчиков.'
  },
  fabric: {
    id: 'fabric',
    tabLabel: 'Fabric',
    label: 'Fabric',
    color: '#e8c39e',
    tileIcon: 'puzzle',
    description: 'Лёгкий и быстрый загрузчик модов.'
  },
  quilt: {
    id: 'quilt',
    tabLabel: 'Quilt',
    label: 'Quilt',
    color: '#a78bfa',
    tileIcon: 'layers',
    description: 'Современный загрузчик, совместимый с большинством модов Fabric.'
  },
  forge: {
    id: 'forge',
    tabLabel: 'Forge',
    label: 'Forge',
    color: '#ffb454',
    tileIcon: 'wrench',
    description: 'Классический загрузчик модов с огромной библиотекой.'
  },
  neoforge: {
    id: 'neoforge',
    tabLabel: 'NeoForge',
    label: 'NeoForge',
    color: '#ff8a52',
    tileIcon: 'flame',
    description: 'Современное продолжение Forge для новых версий Minecraft.'
  }
};

export function loaderMeta(loader) {
  return LOADERS[loader] || LOADERS.vanilla;
}

/**
 * Human label for an instance's loader version. Forge loader ids look like
 * "1.20.1-47.4.32" while the UI displays just "47.4.32".
 */
export function loaderVersionLabel(loader, version, mcVersion) {
  if (version == null || version === '') return '';
  const text = String(version);
  if (loader === 'forge' && mcVersion && text.startsWith(mcVersion + '-')) {
    return text.slice(String(mcVersion).length + 1);
  }
  return text;
}

export const VERSION_TYPES = {
  release: { label: 'Релиз', color: '#7fe08e', tone: 'green' },
  snapshot: { label: 'Снапшот', color: '#8fb8ff', tone: 'blue' },
  old_beta: { label: 'Бета', color: '#ffc47d', tone: 'amber' },
  old_alpha: { label: 'Альфа', color: '#ffb27a', tone: 'amber' }
};

export function versionTypeMeta(type) {
  return VERSION_TYPES[type] || VERSION_TYPES.snapshot;
}

export const VERSION_FILTERS = [
  { id: 'all', label: 'Все' },
  { id: 'release', label: 'Релизы' },
  { id: 'snapshot', label: 'Снапшоты' },
  { id: 'old', label: 'Старые' }
];

export function matchesFilter(version, filter) {
  if (filter === 'all') return true;
  if (filter === 'old') return version.type === 'old_beta' || version.type === 'old_alpha';
  return version.type === filter;
}

export const NAV_ITEMS = [
  { path: '/', label: 'Главная', icon: 'home' },
  { path: '/versions', label: 'Версии', icon: 'layers' },
  { path: '/instances', label: 'Мои сборки', icon: 'boxes' },
  { path: '/packs', label: 'Готовые сборки', icon: 'package' },
  { path: '/mods', label: 'Моды', icon: 'puzzle' },
  { path: '/settings', label: 'Настройки', icon: 'settings' }
];

export const SETTINGS_LIMITS = {
  ramMin: 1024,
  ramMax: 16384,
  ramStep: 512,
  widthMin: 640,
  widthMax: 7680,
  heightMin: 480,
  heightMax: 4320
};
