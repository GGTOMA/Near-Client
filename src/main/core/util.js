import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function readJsonSync(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJsonSync(file, data) {
  ensureDir(path.dirname(file));
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  try {
    fs.renameSync(tmp, file);
  } catch {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
    try { fs.unlinkSync(tmp); } catch {}
  }
}

export function fileSize(file) {
  try { return fs.statSync(file).size; } catch { return -1; }
}

export function fileExists(file) {
  try { return fs.statSync(file).isFile(); } catch { return false; }
}

export function sha1File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha1');
    const stream = fs.createReadStream(file);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function abortError() {
  const e = new Error('Отменено');
  e.name = 'AbortError';
  e.code = 'ABORTED';
  return e;
}

export function isAbortError(e) {
  return !!e && (e.code === 'ABORTED' || e.code === 'ABORT_ERR' || e.name === 'AbortError');
}

export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) { reject(abortError()); return; }
    const cleanup = () => { if (signal) signal.removeEventListener('abort', onAbort); };
    const timer = setTimeout(() => { cleanup(); resolve(); }, ms);
    const onAbort = () => { clearTimeout(timer); cleanup(); reject(abortError()); };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function offlineUuid(name) {
  const hash = crypto.createHash('md5').update('OfflinePlayer:' + name, 'utf8').digest();
  hash[6] = (hash[6] & 0x0f) | 0x30;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString('hex');
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20, 32);
}

export function sanitizeId(s) {
  const out = String(s).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  return out || 'instance';
}

export function randomToken(len = 32) {
  return crypto.randomBytes(Math.ceil(len / 2)).toString('hex').slice(0, len);
}

export function majorFromJavaVersion(v) {
  if (!v) return null;
  const parts = String(v).trim().split(/[._+-]/).map((x) => parseInt(x, 10));
  if (!parts.length || Number.isNaN(parts[0])) return null;
  if (parts[0] === 1) return Number.isNaN(parts[1]) ? null : parts[1];
  return parts[0];
}

export function parseJavaVersionOutput(text) {
  const m = String(text || '').match(/version "([^"]+)"/);
  if (!m) return null;
  return { version: m[1], major: majorFromJavaVersion(m[1]) };
}

export function formatNumber(n) {
  return String(Math.round(Number(n) || 0));
}

export function compareVersionStrings(a, b) {
  const key = (s) => {
    const str = String(s || '');
    const idx = str.indexOf('-');
    const base = idx >= 0 ? str.slice(0, idx) : str;
    const suffix = idx >= 0 ? str.slice(idx + 1) : '';
    return {
      nums: (base.match(/\d+/g) || []).map(Number),
      pre: !!suffix && /[a-z]/i.test(suffix),
      suffix
    };
  };
  const A = key(a);
  const B = key(b);
  const n = Math.max(A.nums.length, B.nums.length);
  for (let i = 0; i < n; i++) {
    const x = A.nums[i] || 0;
    const y = B.nums[i] || 0;
    if (x !== y) return x - y;
  }
  if (A.pre !== B.pre) return A.pre ? -1 : 1;
  if (A.suffix !== B.suffix) {
    const an = (A.suffix.match(/\d+/g) || []).map(Number);
    const bn = (B.suffix.match(/\d+/g) || []).map(Number);
    const m = Math.max(an.length, bn.length);
    for (let i = 0; i < m; i++) {
      const x = an[i] || 0;
      const y = bn[i] || 0;
      if (x !== y) return x - y;
    }
    return A.suffix < B.suffix ? -1 : 1;
  }
  return 0;
}
