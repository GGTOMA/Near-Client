import fs from 'node:fs';
import path from 'node:path';
import { ensureDir, fileSize, sha1File, sleep, abortError } from './util.js';

const USER_AGENT = 'NearClient/1.0.0 (Minecraft launcher)';
const HEADER_TIMEOUT_MS = 45000;

export class HttpError extends Error {
  constructor(status, url) {
    super('HTTP ' + status + ': ' + url);
    this.name = 'HttpError';
    this.status = status;
    this.url = url;
  }
}

const DOWNLOAD_IDLE_TIMEOUT_MS = 60000;

function makeLink(signal, timeoutMs) {
  const ctrl = new AbortController();
  let timedOut = false;
  let timer = null;
  let timeout = timeoutMs || 0;
  const onAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const arm = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (timeout > 0) {
      timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeout);
    }
  };
  arm();
  return {
    ctrl,
    timedOut: () => timedOut,
    touch: (ms) => {
      if (ms != null) timeout = ms;
      arm();
    },
    cleanup: () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  };
}

function headersFor(extra) {
  return Object.assign({ 'user-agent': USER_AGENT }, extra || {});
}

export async function fetchText(url, opts = {}) {
  const retries = opts.retries == null ? 2 : opts.retries;
  const timeoutMs = opts.timeoutMs || 30000;
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (opts.signal && opts.signal.aborted) throw abortError();
    const link = makeLink(opts.signal, timeoutMs);
    try {
      const res = await fetch(url, {
        method: opts.method || 'GET',
        headers: headersFor(Object.assign({ accept: '*/*' }, opts.headers || {})),
        body: opts.body,
        signal: link.ctrl.signal,
        redirect: 'follow'
      });
      if (!res.ok) {
        if (res.status >= 500 || res.status === 429) {
          lastError = new HttpError(res.status, url);
          link.cleanup();
          await sleep(600 * (attempt + 1), opts.signal);
          continue;
        }
        throw new HttpError(res.status, url);
      }
      const text = await res.text();
      link.cleanup();
      return text;
    } catch (e) {
      link.cleanup();
      if (opts.signal && opts.signal.aborted) throw abortError();
      if (e instanceof HttpError && e.status < 500 && e.status !== 429) throw e;
      lastError = e;
      if (attempt === retries) break;
      try {
        await sleep(500 * (attempt + 1), opts.signal);
      } catch (err) {
        throw abortError();
      }
    }
  }
  if (lastError && lastError.name === 'HttpError') throw lastError;
  throw new Error('Не удалось подключиться к ' + url + (lastError && lastError.message ? ' (' + lastError.message + ')' : ''));
}

export async function fetchJson(url, opts = {}) {
  const text = await fetchText(url, opts);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Сервер вернул некорректный JSON: ' + url);
  }
}

const destLocks = new Map();

export function downloadFile(url, dest, opts = {}) {
  if (opts.signal && opts.signal.aborted) return Promise.reject(abortError());
  const key = path.resolve(dest).toLowerCase();
  const prev = destLocks.get(key) || Promise.resolve();
  const run = prev.catch(() => {}).then(() => downloadFileInner(url, dest, opts));
  destLocks.set(key, run);
  const cleanup = () => {
    if (destLocks.get(key) === run) destLocks.delete(key);
  };
  run.then(cleanup, cleanup);
  return run;
}

async function downloadFileInner(url, dest, opts = {}) {
  const { size, sha1, signal, onBytes, retries = 3 } = opts;
  const existing = fileSize(dest);
  if (existing >= 0) {
    if (size != null && existing === size) return { skipped: true, bytes: existing };
    if (size == null && !sha1) return { skipped: true, bytes: existing };
    if (size == null && sha1) {
      try {
        if ((await sha1File(dest)) === sha1) return { skipped: true, bytes: existing };
      } catch {}
    }
  }
  ensureDir(path.dirname(dest));
  const tmp = dest + '.part';
  let lastError = null;
  let prevAttemptBytes = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal && signal.aborted) throw abortError();
    if (onBytes && prevAttemptBytes > 0) {
      onBytes(-prevAttemptBytes, 0);
      prevAttemptBytes = 0;
    }
    const link = makeLink(signal, HEADER_TIMEOUT_MS);
    let attemptBytes = 0;
    try {
      const res = await fetch(url, { headers: headersFor(), signal: link.ctrl.signal, redirect: 'follow' });
      if (!res.ok) {
        if (res.status >= 500 || res.status === 429) {
          lastError = new HttpError(res.status, url);
          link.cleanup();
          await sleep(700 * (attempt + 1), signal);
          continue;
        }
        throw new HttpError(res.status, url);
      }
      if (!res.body) throw new Error('Пустой ответ сервера: ' + url);
      // Headers arrived: the overall deadline is replaced by an idle timeout
      // that is refreshed on every received chunk, so large files are fine.
      link.touch(DOWNLOAD_IDLE_TIMEOUT_MS);
      const total = size || Number(res.headers.get('content-length') || 0) || 0;
      let done = 0;
      let writeError = null;
      const reader = res.body.getReader();
      const ws = fs.createWriteStream(tmp);
      ws.on('error', (e) => { writeError = e; });
      try {
        while (true) {
          const step = await reader.read();
          if (step.done) break;
          link.touch(DOWNLOAD_IDLE_TIMEOUT_MS);
          const chunk = Buffer.from(step.value);
          done += chunk.length;
          attemptBytes = done;
          if (writeError) throw writeError;
          if (!ws.write(chunk)) {
            await new Promise((resolve, reject) => {
              const cleanup = () => {
                ws.removeListener('drain', onDrain);
                ws.removeListener('error', onErr);
              };
              const onDrain = () => { cleanup(); resolve(); };
              const onErr = (err) => { cleanup(); reject(err); };
              ws.once('drain', onDrain);
              ws.once('error', onErr);
            });
          }
          if (onBytes) onBytes(chunk.length, total);
        }
        await new Promise((resolve, reject) => {
          ws.once('error', reject);
          ws.end(() => resolve());
        });
      } catch (e) {
        try { ws.destroy(); } catch {}
        try { await reader.cancel(); } catch {}
        throw e;
      } finally {
        link.cleanup();
      }
      if (total && done !== total) throw new Error('Файл скачан не полностью (' + done + ' из ' + total + ' байт)');
      if (sha1) {
        const actual = await sha1File(tmp);
        if (actual !== sha1) throw new Error('Не совпала контрольная сумма: ' + path.basename(dest));
      }
      try {
        fs.renameSync(tmp, dest);
      } catch (e) {
        try {
          fs.copyFileSync(tmp, dest);
          fs.unlinkSync(tmp);
        } catch (e2) {
          throw e;
        }
      }
      return { skipped: false, bytes: done };
    } catch (e) {
      link.cleanup();
      prevAttemptBytes = attemptBytes;
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
      if (signal && signal.aborted) throw abortError();
      lastError = e;
      if (e instanceof HttpError && e.status >= 400 && e.status < 500 && e.status !== 429) throw e;
      if (attempt === retries) break;
      try {
        await sleep(600 * (attempt + 1), signal);
      } catch (err) {
        throw abortError();
      }
    }
  }
  throw new Error('Не удалось скачать ' + url + (lastError && lastError.message ? ' (' + lastError.message + ')' : ''));
}

export async function downloadMany(items, opts = {}) {
  const concurrency = Math.max(1, opts.concurrency || 8);
  const signal = opts.signal;
  const onProgress = opts.onProgress || null;
  const list = (items || []).filter((it) => it && it.url && it.dest);
  const total = list.length;
  let done = 0;
  let bytes = 0;
  let totalBytes = 0;
  let unknown = 0;
  const pending = [];
  for (const it of list) {
    if (it.size != null) totalBytes += it.size;
    else unknown++;
    const have = fileSize(it.dest);
    if (have >= 0 && (it.size == null ? true : have === it.size)) {
      done++;
      if (it.size != null) bytes += it.size;
    } else {
      pending.push(it);
    }
  }
  let lastEmit = 0;
  const emit = (force) => {
    if (!onProgress) return;
    const now = Date.now();
    if (!force && now - lastEmit < 90) return;
    lastEmit = now;
    let frac;
    if (unknown === 0 && totalBytes > 0) frac = Math.min(1, bytes / totalBytes);
    else frac = total > 0 ? Math.min(1, done / total) : 1;
    onProgress({ done, total, bytes, totalBytes, frac });
  };
  emit(true);
  if (pending.length === 0) {
    return { done, total, bytes, totalBytes };
  }
  if (signal && signal.aborted) throw abortError();
  const local = new AbortController();
  const abortAll = () => local.abort();
  if (signal) signal.addEventListener('abort', abortAll, { once: true });
  let firstError = null;
  let next = 0;
  const worker = async () => {
    while (true) {
      if (firstError || local.signal.aborted) return;
      const idx = next++;
      if (idx >= pending.length) return;
      const it = pending[idx];
      try {
        const res = await downloadFile(it.url, it.dest, {
          size: it.size,
          sha1: it.sha1,
          signal: local.signal,
          retries: opts.retries == null ? 3 : opts.retries,
          onBytes: (delta) => {
            bytes += delta;
            if (!firstError) emit(false);
          }
        });
        if (res.skipped && it.size != null) bytes += it.size;
        done++;
        if (!firstError) emit(false);
      } catch (e) {
        if (!firstError) {
          firstError = signal && signal.aborted ? abortError() : e;
          local.abort();
        }
        return;
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, () => worker()));
  } finally {
    if (signal) signal.removeEventListener('abort', abortAll);
  }
  emit(true);
  if (signal && signal.aborted) throw abortError();
  if (firstError) throw firstError;
  return { done, total, bytes, totalBytes };
}
