// Локальный mock-сервер Modrinth + CurseForge API для тестов Near Client.
// Никаких внешних запросов: всё поднимается на 127.0.0.1 со случайным портом.
import http from 'node:http';
import crypto from 'node:crypto';

export function sha1(buf) {
  return crypto.createHash('sha1').update(buf).digest('hex');
}

export function catchError(fn) {
  try { fn(); return null; } catch (e) { return e; }
}

export async function catchReject(promise) {
  try { await promise; return null; } catch (e) { return e; }
}

export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitTask(manager, id, timeoutMs) {
  const limit = Date.now() + (timeoutMs || 10000);
  let task = null;
  while (Date.now() < limit) {
    task = manager.listTasks().find((t) => t.id === id) || null;
    if (task && task.status !== 'running') return task;
    await delay(40);
  }
  return task;
}

export const BUF = {
  sodium: Buffer.from('sodium-release-file-'.repeat(120)),
  beta: Buffer.from('sodium-beta-file-'.repeat(40)),
  old: Buffer.from('sodium-old-file-'.repeat(20)),
  newer: Buffer.from('sodium-newer-mc-file-'.repeat(20)),
  forge: Buffer.from('sodium-forge-file-'.repeat(20)),
  quilt: Buffer.from('sodium-quilt-file-'.repeat(30)),
  lithium: Buffer.from('lithium-fabric-file-'.repeat(70)),
  jeiForge: Buffer.from('jei-forge-1.20.1-file-'.repeat(90)),
  jeiFabric: Buffer.from('jei-fabric-1.20.1-file-'.repeat(90)),
  corrupt: Buffer.from('corrupt-payload-'.repeat(30))
};

export const SHA = {};
for (const key of Object.keys(BUF)) SHA[key] = sha1(BUF[key]);

const CF_MOD_JEI = {
  id: 238222,
  slug: 'jei',
  name: 'Just Enough Items (JEI)',
  summary: 'View items and recipes',
  authors: [{ name: 'mezz' }],
  categories: [{ name: 'Utility' }],
  downloadCount: 198000000,
  thumbsUpCount: 12000,
  links: { websiteUrl: 'https://www.curseforge.com/minecraft/mc-mods/jei' },
  allowModDistribution: true
};

const CF_MOD_CREATE = {
  id: 328085,
  slug: 'create',
  name: 'Create',
  summary: 'Building tools and aesthetic technology',
  authors: [{ name: 'simibubi' }],
  categories: [{ name: 'Technology' }],
  downloadCount: 90000000,
  thumbsUpCount: 9000,
  links: { websiteUrl: 'https://www.curseforge.com/minecraft/mc-mods/create' },
  allowModDistribution: true
};

export function createModMock() {
  const requests = [];
  const validKeys = new Set(['test-key', 'cf-test-key', 'manager-key', 'env-key']);
  let origin = '';

  const files = new Map([
    ['/files/sodium-release.jar', BUF.sodium],
    ['/files/sodium-quilt.jar', BUF.quilt],
    ['/files/lithium.jar', BUF.lithium],
    ['/files/jei-forge.jar', BUF.jeiForge],
    ['/files/jei-fabric.jar', BUF.jeiFabric],
    ['/files/corrupt.jar', BUF.corrupt]
  ]);

  const send = (res, status, body, type) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    res.writeHead(status, {
      'content-type': type || 'application/json; charset=utf-8',
      'content-length': buf.length,
      connection: 'close'
    });
    res.end(buf);
  };
  const json = (res, status, obj) => send(res, status, JSON.stringify(obj));

  const mrFile = (urlPath, fileName, buf) => ({
    primary: true,
    filename: fileName,
    url: origin + urlPath,
    size: buf.length,
    hashes: { sha1: sha1(buf) }
  });

  const mrVer = (id, num, loaders, type, date, mc, urlPath, fileName, buf) => ({
    id,
    project_id: 'AANobbMI',
    name: num,
    version_number: num,
    version_type: type,
    date_published: date,
    game_versions: [mc],
    loaders,
    files: [mrFile(urlPath, fileName, buf)]
  });

  const sodiumVersions = () => [
    mrVer('ver-sodium-forge-9.0.0', '9.0.0', ['forge'], 'release', '2026-03-01T00:00:00Z', '1.20.1', '/files/never-forge.jar', 'sodium-forge-9.0.0.jar', BUF.forge),
    mrVer('ver-sodium-beta-0.7.0', '0.7.0', ['fabric'], 'beta', '2026-04-01T00:00:00Z', '1.20.1', '/files/never-beta.jar', 'sodium-beta-0.7.0.jar', BUF.beta),
    mrVer('ver-sodium-0.5.0', '0.5.0', ['fabric'], 'release', '2025-01-01T00:00:00Z', '1.20.1', '/files/never-old.jar', 'sodium-0.5.0.jar', BUF.old),
    mrVer('ver-sodium-0.6.0', '0.6.0', ['fabric'], 'release', '2026-02-01T00:00:00Z', '1.20.1', '/files/sodium-release.jar', 'sodium-0.6.0.jar', BUF.sodium),
    mrVer('ver-sodium-0.8.0-mc1211', '0.8.0', ['fabric'], 'release', '2026-05-01T00:00:00Z', '1.21.1', '/files/never-new.jar', 'sodium-0.8.0.jar', BUF.newer),
    mrVer('ver-sodium-quilt-0.6.5', '0.6.5', ['quilt'], 'release', '2026-01-15T00:00:00Z', '1.20.1', '/files/sodium-quilt.jar', 'sodium-quilt-0.6.5.jar', BUF.quilt)
  ];

  const lithiumVersions = () => [
    {
      id: 'ver-lithium-0.16.0',
      project_id: 'gvQqBUqZ',
      name: 'lithium-0.16.0',
      version_number: '0.16.0',
      version_type: 'release',
      date_published: '2026-01-10T00:00:00Z',
      game_versions: ['1.20.1'],
      loaders: ['fabric'],
      files: [{
        primary: true,
        filename: '../lithium-0.16.jar',
        url: origin + '/files/lithium.jar',
        size: BUF.lithium.length,
        hashes: { sha1: SHA.lithium }
      }]
    }
  ];

  const cfMod = () => Object.assign({}, CF_MOD_JEI, { logo: { thumbnailUrl: origin + '/icon.png' } });

  const cfFiles = () => [
    {
      id: 7014280,
      modId: 238222,
      displayName: 'JEI 1.20.1 Forge 19.24.0.317',
      fileName: 'jei-1.20.1-forge-19.24.0.317.jar',
      releaseType: 1,
      fileDate: '2025-06-01T00:00:00Z',
      fileLength: BUF.jeiForge.length,
      gameVersions: ['1.20.1', 'Forge'],
      hashes: [{ algo: 1, value: SHA.jeiForge }, { algo: 2, value: '0'.repeat(40) }]
    },
    {
      id: 7014281,
      modId: 238222,
      displayName: 'JEI 1.20.1 Fabric 19.24.0.317',
      fileName: 'jei-1.20.1-fabric-19.24.0.317.jar',
      releaseType: 1,
      fileDate: '2025-06-02T00:00:00Z',
      fileLength: BUF.jeiFabric.length,
      gameVersions: ['1.20.1', 'Fabric'],
      hashes: [{ algo: 1, value: SHA.jeiFabric }]
    },
    {
      id: 7014282,
      modId: 238222,
      displayName: 'JEI 1.19.2 Forge',
      fileName: 'jei-1.19.2-forge.jar',
      releaseType: 1,
      fileDate: '2024-01-01T00:00:00Z',
      fileLength: 100,
      gameVersions: ['1.19.2', 'Forge'],
      hashes: [{ algo: 1, value: '1'.repeat(40) }]
    },
    {
      id: 7014283,
      modId: 238222,
      displayName: 'JEI 1.20.1 Forge Beta',
      fileName: 'jei-1.20.1-forge-beta.jar',
      releaseType: 2,
      fileDate: '2025-07-01T00:00:00Z',
      fileLength: 100,
      gameVersions: ['1.20.1', 'Forge'],
      hashes: [{ algo: 1, value: '2'.repeat(40) }]
    }
  ];

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, origin || 'http://127.0.0.1');
    const query = Object.fromEntries(u.searchParams.entries());
    requests.push({ method: req.method, path: u.pathname, query, headers: req.headers });
    const key = String(req.headers['x-api-key'] || '');
    try {
      if (req.method !== 'GET') return json(res, 405, { error: 'method' });

      if (u.pathname === '/mr/search') {
        return json(res, 200, {
          hits: [
            {
              project_id: 'AANobbMI', slug: 'sodium', title: 'Sodium', description: 'Modern rendering engine',
              author: 'jellysquid3', icon_url: origin + '/icon.png', downloads: 198400000, follows: 4520,
              categories: ['optimization', 'fabric'], versions: ['1.20.1'], license: { id: 'LGPL-3.0' }
            },
            {
              project_id: 'gvQqBUqZ', slug: 'lithium', title: 'Lithium', description: 'No-compromise game logic optimization',
              author: 'jellysquid3', icon_url: origin + '/icon.png', downloads: 45200000, follows: 2100,
              categories: ['optimization', 'fabric'], versions: ['1.20.1'], license: { id: 'LGPL-3.0' }
            }
          ],
          total_hits: 42,
          limit: Number(query.limit || 20),
          offset: Number(query.offset || 0)
        });
      }
      if (u.pathname === '/mr/project/sodium') {
        return json(res, 200, { id: 'AANobbMI', slug: 'sodium', title: 'Sodium', icon_url: origin + '/icon.png', author: 'jellysquid3' });
      }
      if (u.pathname === '/mr/project/sodium/version') return json(res, 200, sodiumVersions());
      if (u.pathname === '/mr/project/lithium') {
        return json(res, 200, { id: 'gvQqBUqZ', slug: 'lithium', title: 'Lithium', icon_url: origin + '/icon.png', author: ['jellysquid3', 'CaffeineMC'] });
      }
      if (u.pathname === '/mr/project/lithium/version') return json(res, 200, lithiumVersions());
      if (u.pathname.startsWith('/mr/')) return json(res, 404, { error: 'not_found' });

      if (u.pathname.startsWith('/cf/')) {
        if (!validKeys.has(key)) return json(res, 401, { error: 'invalid_api_key' });
        if (u.pathname === '/cf/mods/search') {
          if (query.slug === 'missing') return json(res, 200, { data: [], pagination: { totalCount: 0 } });
          if (query.slug) return json(res, 200, { data: [cfMod()], pagination: { totalCount: 1 } });
          return json(res, 200, {
            data: [cfMod(), Object.assign({}, CF_MOD_CREATE, { logo: { thumbnailUrl: origin + '/icon.png' } })],
            pagination: { totalCount: 2, index: Number(query.index || 0), pageSize: Number(query.pageSize || 20) }
          });
        }
        if (u.pathname === '/cf/mods/238222/files') return json(res, 200, { data: cfFiles() });
        const fm = u.pathname.match(/^\/cf\/mods\/238222\/files\/(\d+)$/);
        if (fm) {
          const file = cfFiles().find((f) => String(f.id) === fm[1]);
          return file ? json(res, 200, { data: file }) : json(res, 404, { error: 'not_found' });
        }
        const dm = u.pathname.match(/^\/cf\/mods\/238222\/files\/(\d+)\/download-url$/);
        if (dm) {
          if (dm[1] === '7014280') return json(res, 200, { data: origin + '/files/jei-forge.jar' });
          if (dm[1] === '7014281') return json(res, 200, { data: origin + '/files/jei-fabric.jar' });
          return json(res, 404, { error: 'not_found' });
        }
        return json(res, 404, { error: 'not_found' });
      }

      if (u.pathname.startsWith('/files/')) {
        const buf = files.get(u.pathname);
        if (!buf) return send(res, 404, 'not found', 'text/plain');
        return send(res, 200, buf, 'application/octet-stream');
      }
      return json(res, 404, { error: 'not_found' });
    } catch (e) {
      return json(res, 500, { error: String((e && e.message) || e) });
    }
  });

  return {
    requests,
    validKeys,
    async listen() {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          origin = 'http://127.0.0.1:' + server.address().port;
          resolve();
        });
      });
      return origin;
    },
    async close() {
      try { if (server.closeAllConnections) server.closeAllConnections(); } catch {}
      await new Promise((resolve) => server.close(() => resolve()));
    }
  };
}
