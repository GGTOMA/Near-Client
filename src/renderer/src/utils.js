export const LOADER_META = {
  vanilla: { label: 'Vanilla', color: '#34d399' },
  fabric: { label: 'Fabric', color: '#e8c39e' },
  quilt: { label: 'Quilt', color: '#a78bfa' },
  forge: { label: 'Forge', color: '#f59e0b' },
  neoforge: { label: 'NeoForge', color: '#f97316' }
};
export const LOADER_ORDER = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'];
export const loaderMeta = (l) => LOADER_META[l] || LOADER_META.vanilla;

export const VERSION_TYPE_META = {
  release: { label: 'Релиз', color: '#34d399' },
  snapshot: { label: 'Снапшот', color: '#5aa9e6' },
  old_beta: { label: 'Бета', color: '#e0b45c' },
  old_alpha: { label: 'Альфа', color: '#e0b45c' }
};
export const versionTypeMeta = (t) => VERSION_TYPE_META[t] || { label: t || '—', color: '#8ba39e' };

export function parseHash() {
  let raw = (location.hash || '').replace(/^#/, '');
  // Percent-encoded separators survive argv parsing in the screenshot tool.
  raw = raw.replace(/%3D/gi, '=').replace(/%26/gi, '&');
  const qi = raw.indexOf('?');
  const p = qi >= 0 ? raw.slice(0, qi) : raw;
  const q = qi >= 0 ? raw.slice(qi + 1) : '';
  let path = p.replace(/^\/+/, '').replace(/\/+$/, '');
  path = path ? '/' + path : '/';
  return { path, params: new URLSearchParams(q) };
}

export const isMockActive = () => {
  try {
    if (parseHash().params.has('mock')) return true;
  } catch (e) { /* ignore */ }
  return typeof window !== 'undefined' && !window.nlauncher;
};

export function buildHash(path) {
  const [p, q = ''] = String(path).split('?');
  const params = new URLSearchParams(q);
  if (isMockActive()) params.set('mock', '1');
  const query = params.toString();
  return '#' + (p.startsWith('/') ? p : '/' + p) + (query ? '?' + query : '');
}

export function navigateTo(path) {
  const next = buildHash(path);
  if (location.hash !== next) location.hash = next;
}

const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return dateFmt.format(d).replace(/\./g, '');
}

export function formatRelative(ts) {
  if (!ts) return 'Никогда';
  const diff = Date.now() - ts;
  if (diff < 60000) return 'Только что';
  const m = Math.floor(diff / 60000);
  if (m < 60) return m + ' мин назад';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' ч назад';
  const d = Math.floor(h / 24);
  if (d === 1) return 'Вчера';
  if (d < 7) return d + ' дн назад';
  return formatDate(new Date(ts).toISOString());
}

const pad = (n) => String(n).padStart(2, '0');
export function formatElapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? h + ':' + pad(m) + ':' + pad(s % 60) : m + ':' + pad(s % 60);
}

export function formatBytes(bytes) {
  if (!bytes) return '0 МБ';
  const mb = bytes / 1048576;
  if (mb >= 1024) return (mb / 1024).toFixed(1).replace('.', ',') + ' ГБ';
  return Math.max(1, Math.round(mb)) + ' МБ';
}

export function formatRam(mb) {
  const gb = mb / 1024;
  return (Number.isInteger(gb) ? String(gb) : gb.toFixed(1).replace('.', ',')) + ' ГБ';
}

export function taskPercent(task) {
  if (!task || !task.progress || !task.progress.total) return null;
  const p = (task.progress.current / task.progress.total) * 100;
  return Math.max(0, Math.min(100, Math.round(p)));
}

export function latestTaskFor(tasks, instanceId) {
  if (!tasks) return null;
  let best = null;
  for (const t of tasks) {
    if (t.instanceId !== instanceId) continue;
    if (!best || (t.startedAt || 0) > (best.startedAt || 0)) best = t;
  }
  return best;
}

export function rgba(hex, alpha) {
  const h = String(hex || '#8b5cf6').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return 'rgba(139,92,246,' + alpha + ')';
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
}

export function initials(name) {
  const s = String(name || '?').trim();
  return (s[0] || '?').toUpperCase();
}

export function errText(e) {
  if (!e) return 'Неизвестная ошибка';
  if (typeof e === 'string') return e;
  return e.message || e.error || 'Неизвестная ошибка';
}

export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}
export const countLabel = (n, one, few, many) => n + ' ' + plural(n, one, few, many);
