// Formatting + small shared helpers. Russian locale throughout.

export function plural(n, forms) {
  const abs = Math.abs(Number(n) || 0);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

export function formatNumber(n) {
  return new Intl.NumberFormat('ru-RU').format(Number(n) || 0);
}

const MONTHS_SHORT = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];

function toDate(value) {
  if (value == null) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(value, { withYear = true } = {}) {
  const d = toDate(value);
  if (!d) return '—';
  const day = d.getDate();
  const month = MONTHS_SHORT[d.getMonth()];
  return withYear ? day + ' ' + month + ' ' + d.getFullYear() : day + ' ' + month;
}

export function formatTime(value) {
  const d = toDate(value);
  if (!d) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return hh + ':' + mm;
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function formatRelative(value) {
  const d = toDate(value);
  if (!d) return 'ещё не запускалась';
  const now = new Date();
  const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (diffDays <= 0) return 'сегодня, ' + formatTime(d);
  if (diffDays === 1) return 'вчера, ' + formatTime(d);
  if (diffDays >= 2 && diffDays <= 6) {
    return diffDays + ' ' + plural(diffDays, ['день', 'дня', 'дней']) + ' назад';
  }
  return formatDate(d);
}

export function formatMb(mb) {
  const n = Number(mb) || 0;
  const gb = n / 1024;
  const text = Number.isInteger(gb) ? String(gb) : gb.toFixed(1).replace('.', ',');
  return text + ' ГБ';
}

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(1).replace('.', ',') + ' ГБ';
  if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1).replace('.', ',') + ' МБ';
  if (n >= 1024) return Math.round(n / 1024) + ' КБ';
  return n + ' Б';
}

export function percentOf(progress) {
  if (!progress) return 0;
  const current = Number(progress.current) || 0;
  const total = Number(progress.total) || 100;
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((current / total) * 100)));
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Extract a readable Russian (or raw) message from anything thrown. */
export function errorMessage(err, fallback = 'Неизвестная ошибка') {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (err.message) return String(err.message);
  if (err.error) return String(err.error);
  try {
    return JSON.stringify(err);
  } catch {
    return fallback;
  }
}

export const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

/** Returns '' when valid or a Russian error string. */
export function validateNickname(raw) {
  const name = String(raw == null ? '' : raw).trim();
  if (!name) return 'Введите никнейм.';
  if (name.length < 3) return 'Ник слишком короткий: нужно от 3 до 16 символов.';
  if (name.length > 16) return 'Ник слишком длинный: нужно от 3 до 16 символов.';
  if (!NICK_RE.test(name)) return 'В нике допустимы только латинские буквы, цифры и «_».';
  return '';
}

/** Deterministic pleasant gradient for an account avatar. */
export function avatarGradient(name) {
  const palette = [
    ['#8b5cf6', '#22d3ee'],
    ['#f59e0b', '#f97316'],
    ['#34d399', '#22d3ee'],
    ['#f472b6', '#8b5cf6'],
    ['#60a5fa', '#6366f1'],
    ['#fbbf24', '#f472b6']
  ];
  let hash = 0;
  const text = String(name || '?');
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  const pair = palette[hash % palette.length];
  return 'linear-gradient(135deg, ' + pair[0] + ', ' + pair[1] + ')';
}

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

/** Clean short log level detection for the console modal. */
export function logLevel(line) {
  const text = String(line || '');
  if (/\b(ERROR|FATAL|SEVERE)\b|Exception|Error:|\bat\s+[\w.$]+\(/i.test(text)) return 'error';
  if (/\bWARN(ING)?\b/i.test(text)) return 'warn';
  if (/\bDEBUG\b|\bTRACE\b/i.test(text)) return 'debug';
  return 'info';
}
