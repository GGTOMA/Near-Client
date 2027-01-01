// Hash router with mock-mode preservation and deep-link friendly query parsing.
//
// The Electron main process may pass the route into the hash either as
// "#/versions?mock=1" or (because it strips the leading slash / truncates at
// the second "=" in some shells) as "#versions?mock". To stay robust we
// normalise both forms and also accept percent-encoded "=" (%3D) in the query.

import { useEffect, useState } from 'react';

export const ROUTES = ['/', '/versions', '/instances', '/settings'];

function decodeSafe(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Parse a location.hash into { path, query }. */
export function parseHash(hash) {
  let raw = String(hash == null ? '' : hash).replace(/^#/, '');
  // Tolerate URL-encoded separators used to survive argv parsing.
  raw = raw.replace(/%3D/gi, '=').replace(/%26/gi, '&');

  const qIndex = raw.indexOf('?');
  let pathPart = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
  const queryPart = qIndex >= 0 ? raw.slice(qIndex + 1) : '';

  pathPart = pathPart.trim();
  if (!pathPart) pathPart = '/';
  if (!pathPart.startsWith('/')) pathPart = '/' + pathPart;
  pathPart = pathPart.replace(/\/+$/, '');
  if (!pathPart) pathPart = '/';

  const query = {};
  if (queryPart) {
    for (const piece of queryPart.split('&')) {
      if (!piece) continue;
      const eq = piece.indexOf('=');
      if (eq === -1) {
        query[decodeSafe(piece)] = true;
      } else {
        const key = decodeSafe(piece.slice(0, eq));
        const value = decodeSafe(piece.slice(eq + 1));
        if (key) query[key] = value;
      }
    }
  }
  return { path: pathPart, query };
}

/** True for "?flag", "?flag=1", "?flag=true" (and "?flag=0" -> false). */
export function hasFlag(query, key) {
  if (!query || !(key in query)) return false;
  const value = query[key];
  if (value === true || value === '') return true;
  return value === '1' || value === 'true' || value === 'yes' || value === 'on';
}

export function queryFromHash(hash) {
  return parseHash(hash == null ? (typeof location !== 'undefined' ? location.hash : '') : hash).query;
}

/** Mock mode is active when the hash asks for it or the preload bridge is absent. */
export function isMockMode(hash) {
  if (typeof window === 'undefined') return false;
  const h = hash == null ? window.location.hash : hash;
  if (hasFlag(queryFromHash(h), 'mock')) return true;
  return !window.nlauncher;
}

/**
 * Build the hash for a route. In mock mode every link keeps "?mock=1".
 * @param {string} to  e.g. "/versions" or "/versions?version=1.20.1"
 * @param {object} [opts] { query?: object, replace?: boolean }
 */
export function buildHash(to, opts = {}) {
  const text = String(to || '/');
  const qi = text.indexOf('?');
  const path = qi >= 0 ? text.slice(0, qi) : text;
  const query = {};
  if (qi >= 0) {
    for (const piece of text.slice(qi + 1).split('&')) {
      if (!piece) continue;
      const eq = piece.indexOf('=');
      if (eq === -1) query[decodeSafe(piece)] = '1';
      else query[decodeSafe(piece.slice(0, eq))] = decodeSafe(piece.slice(eq + 1));
    }
  }
  Object.assign(query, opts.query || {});

  const mock = isMockMode();
  delete query.mock;
  if (mock) query.mock = '1';

  // stable, readable key order: mock first, then the rest
  const keys = Object.keys(query).filter((k) => query[k] !== undefined && query[k] !== null && query[k] !== '');
  keys.sort((a, b) => (a === 'mock' ? -1 : b === 'mock' ? 1 : 0));
  const qs = keys.map((k) => k + '=' + encodeURIComponent(String(query[k]))).join('&');
  return '#' + (path || '/') + (qs ? '?' + qs : '');
}

export function navigate(to, opts = {}) {
  const hash = buildHash(to, opts);
  if (opts.replace) {
    try {
      history.replaceState(null, '', hash);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch {
      location.hash = hash;
    }
  } else if (location.hash !== hash) {
    location.hash = hash;
  }
}

export function useHashRoute() {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
