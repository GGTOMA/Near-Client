// Интеграционные тесты провайдеров модов против локального mock-сервера:
// реальные HTTP-запросы, заголовки, выбор версии/файла, fallback download-url.
import * as mods from '../../src/main/core/mods.js';
import { createModMock, BUF, SHA, catchReject } from './mod-mock.mjs';

function setEnv(key, value) {
  if (value == null) delete process.env[key];
  else process.env[key] = value;
}

export async function runNetworkTests({ group, check, eq }) {
  await group('Моды: Modrinth API (локальный mock)', async () => {
    const mock = createModMock();
    const prevMr = process.env.NEAR_CLIENT_MODRINTH_API;
    const prevCf = process.env.NEAR_CLIENT_CURSEFORGE_API;
    try {
      const base = await mock.listen();
      process.env.NEAR_CLIENT_MODRINTH_API = base + '/mr';
      process.env.NEAR_CLIENT_CURSEFORGE_API = base + '/cf';

      const res = await mods.searchMods({ source: 'modrinth', query: 'sodium', mcVersion: '1.20.1', loader: 'fabric', limit: 6, offset: 3 });
      eq(res.source, 'modrinth', 'поиск: source modrinth');
      eq(res.total, 42, 'поиск: total из total_hits');
      eq(res.hits.length, 2, 'поиск: две нормализованные записи');
      eq(res.hits[0].slug, 'sodium', 'поиск: первый — Sodium');
      eq(res.hits[0].title, 'Sodium', 'поиск: название');
      eq(res.hits[0].source, 'modrinth', 'поиск: source записи');
      eq(res.hits[0].downloads, 198400000, 'поиск: скачивания');
      eq(res.hits[0].follows, 4520, 'поиск: подписки');
      eq(res.hits[0].iconUrl, base + '/icon.png', 'поиск: иконка');
      eq(res.hits[0].license, 'LGPL-3.0', 'поиск: лицензия');
      eq(res.hits[0].pageUrl, mods.MODRINTH_PAGE + 'sodium', 'поиск: ссылка на проект');
      eq(res.hits[1].slug, 'lithium', 'поиск: второй — Lithium');

      const req = mock.requests.find((r) => r.path === '/mr/search');
      eq(req.query.query, 'sodium', 'запрос: query');
      eq(req.query.limit, '6', 'запрос: limit');
      eq(req.query.offset, '3', 'запрос: offset');
      eq(req.query.index, 'relevance', 'запрос: сортировка по релевантности');
      eq(JSON.stringify(JSON.parse(req.query.facets)), JSON.stringify([['project_type:mod'], ['categories:fabric'], ['versions:1.20.1']]), 'запрос: facets (fabric + 1.20.1)');
      check(/NearClient\//.test(String(req.headers['user-agent'] || '')), 'запрос: подписанный User-Agent NearClient');
      check(req.headers['x-api-key'] === undefined, 'запрос: ключ CurseForge не утекает в Modrinth');

      const res2 = await mods.searchMods({ source: 'modrinth' });
      eq(res2.hits.length, 2, 'пустой поиск: hits');
      const req2 = mock.requests[mock.requests.length - 1];
      eq(req2.path, '/mr/search', 'пустой поиск: путь');
      eq(req2.query.query, undefined, 'пустой поиск: query не передаётся');
      eq(req2.query.index, 'downloads', 'пустой поиск: сортировка по скачиваниям');
      eq(req2.query.limit, '20', 'пустой поиск: limit по умолчанию 20');
      eq(req2.query.offset, '0', 'пустой поиск: offset 0');
      eq(JSON.parse(req2.query.facets).length, 1, 'пустой поиск: facets только project_type');

      const sodium = await mods.resolveModEntry({ source: 'modrinth', slug: 'sodium' }, { mcVersion: '1.20.1', loader: 'fabric' });
      eq(sodium.source, 'modrinth', 'resolve sodium: source');
      eq(sodium.projectId, 'AANobbMI', 'resolve sodium: projectId');
      eq(sodium.slug, 'sodium', 'resolve sodium: slug');
      eq(sodium.title, 'Sodium', 'resolve sodium: title');
      eq(sodium.author, 'jellysquid3', 'resolve sodium: автор из проекта');
      eq(sodium.versionId, 'ver-sodium-0.6.0', 'resolve sodium: выбран release 0.6.0 (не beta 0.7.0 и не 0.8.0 для 1.21.1)');
      eq(sodium.versionNumber, '0.6.0', 'resolve sodium: номер версии');
      eq(sodium.versionType, 'release', 'resolve sodium: тип release');
      eq(sodium.fileName, 'sodium-0.6.0.jar', 'resolve sodium: имя файла');
      eq(sodium.url, base + '/files/sodium-release.jar', 'resolve sodium: URL файла');
      eq(sodium.size, BUF.sodium.length, 'resolve sodium: размер');
      eq(sodium.sha1, SHA.sodium, 'resolve sodium: sha1');
      eq(sodium.direct, false, 'resolve sodium: direct false');
      eq(sodium.pageUrl, mods.MODRINTH_PAGE + 'sodium', 'resolve sodium: pageUrl');
      eq(sodium.iconUrl, base + '/icon.png', 'resolve sodium: иконка');

      const quilt = await mods.resolveModEntry({ source: 'modrinth', slug: 'sodium' }, { mcVersion: '1.20.1', loader: 'quilt' });
      eq(quilt.versionId, 'ver-sodium-quilt-0.6.5', 'resolve quilt: выбран quilt-файл, несмотря на более старую дату');
      eq(quilt.fileName, 'sodium-quilt-0.6.5.jar', 'resolve quilt: имя файла');
      eq(quilt.url, base + '/files/sodium-quilt.jar', 'resolve quilt: URL');
      eq(quilt.sha1, SHA.quilt, 'resolve quilt: sha1');

      const lithium = await mods.resolveModEntry({ source: 'modrinth', slug: 'lithium' }, { mcVersion: '1.20.1', loader: 'fabric' });
      eq(lithium.versionId, 'ver-lithium-0.16.0', 'resolve lithium: версия');
      eq(lithium.fileName, 'lithium-0.16.jar', 'resolve lithium: ../ в имени файла очищен');
      eq(lithium.url, base + '/files/lithium.jar', 'resolve lithium: URL');
      eq(lithium.size, BUF.lithium.length, 'resolve lithium: размер');
      eq(lithium.sha1, SHA.lithium, 'resolve lithium: sha1');
      eq(lithium.author, 'jellysquid3, CaffeineMC', 'resolve lithium: авторы-массив склеены');
      eq(lithium.title, 'Lithium', 'resolve lithium: title');

      const noVer = await catchReject(mods.resolveModEntry({ source: 'modrinth', slug: 'sodium' }, { mcVersion: '1.19.2', loader: 'fabric' }));
      check(!!noVer && /Нет подходящей версии/.test(noVer.message) && /Sodium/.test(noVer.message) && /1\.19\.2/.test(noVer.message), 'нет версии под 1.19.2 → понятная ошибка: ' + (noVer && noVer.message));
      const missing = await catchReject(mods.resolveModEntry({ source: 'modrinth', slug: 'nope' }, { mcVersion: '1.20.1', loader: 'fabric' }));
      check(!!missing && /не найден на Modrinth/.test(missing.message) && /nope/.test(missing.message), '404 Modrinth → «не найден на Modrinth»');

      eq(mock.requests.filter((r) => r.path === '/mr/search').length, 2, 'ровно два поисковых запроса');
      check(mock.requests.every((r) => r.headers['x-api-key'] === undefined), 'ни один запрос к Modrinth не содержит x-api-key');
      check(mock.requests.some((r) => r.path === '/mr/project/sodium') && mock.requests.some((r) => r.path === '/mr/project/sodium/version'), 'resolve запрашивает проект и список версий');
      check(mock.requests.some((r) => r.path === '/mr/project/lithium' && r.headers['x-api-key'] === undefined), 'lithium: запрос без ключа');
    } finally {
      setEnv('NEAR_CLIENT_MODRINTH_API', prevMr);
      setEnv('NEAR_CLIENT_CURSEFORGE_API', prevCf);
      await mock.close();
    }
  });

  await group('Моды: CurseForge API (локальный mock)', async () => {
    const mock = createModMock();
    const prevMr = process.env.NEAR_CLIENT_MODRINTH_API;
    const prevCf = process.env.NEAR_CLIENT_CURSEFORGE_API;
    try {
      const base = await mock.listen();
      process.env.NEAR_CLIENT_MODRINTH_API = base + '/mr';
      process.env.NEAR_CLIENT_CURSEFORGE_API = base + '/cf';

      const noKey = await catchReject(mods.searchMods({ source: 'curseforge', query: 'jei' }));
      check(!!noKey && noKey.code === 'CF_KEY_REQUIRED', 'CurseForge без ключа → CF_KEY_REQUIRED');
      check(mock.requests.length === 0, 'без ключа запрос к CurseForge не отправляется');
      check(!!noKey && /console\.curseforge\.com/.test(noKey.message), 'ошибка подсказывает где получить ключ');

      const wrong = await catchReject(mods.searchCurseForge({ query: 'jei', apiKey: 'wrong-key' }));
      check(!!wrong && wrong.code === 'CF_AUTH', '401 CurseForge → CF_AUTH');
      check(!!wrong && /отклонил API-ключ/.test(wrong.message), 'текст ошибки CF_AUTH');
      check(mock.requests.some((r) => r.path === '/cf/mods/search' && r.headers['x-api-key'] === 'wrong-key'), 'запрос с неверным ключом дошёл до сервера');

      const res = await mods.searchMods({ source: 'curseforge', query: 'jei', mcVersion: '1.20.1', loader: 'forge', apiKey: 'test-key', limit: 10, offset: 5 });
      eq(res.source, 'curseforge', 'поиск CF: source');
      eq(res.total, 2, 'поиск CF: total из pagination.totalCount');
      eq(res.hits.length, 2, 'поиск CF: две записи');
      eq(res.hits[0].source, 'curseforge', 'поиск CF: source записи');
      eq(res.hits[0].id, '238222', 'поиск CF: id строкой');
      eq(res.hits[0].projectId, '238222', 'поиск CF: projectId');
      eq(res.hits[0].slug, 'jei', 'поиск CF: slug');
      eq(res.hits[0].title, 'Just Enough Items (JEI)', 'поиск CF: название');
      eq(res.hits[0].description, 'View items and recipes', 'поиск CF: описание');
      eq(res.hits[0].author, 'mezz', 'поиск CF: автор');
      eq(res.hits[0].iconUrl, base + '/icon.png', 'поиск CF: иконка');
      eq(res.hits[0].downloads, 198000000, 'поиск CF: скачивания');
      eq(res.hits[0].follows, 12000, 'поиск CF: лайки');
      eq(res.hits[0].pageUrl, 'https://www.curseforge.com/minecraft/mc-mods/jei', 'поиск CF: ссылка');
      eq(res.hits[1].slug, 'create', 'поиск CF: второй — Create');

      const req = mock.requests.filter((r) => r.path === '/cf/mods/search').pop();
      eq(req.query.gameId, '432', 'поиск CF: gameId');
      eq(req.query.classId, '6', 'поиск CF: classId');
      eq(req.query.gameVersion, '1.20.1', 'поиск CF: gameVersion');
      eq(req.query.modLoaderType, '1', 'поиск CF: Forge → 1');
      eq(req.query.searchFilter, 'jei', 'поиск CF: searchFilter');
      eq(req.query.sortField, '2', 'поиск CF: сортировка по релевантности');
      eq(req.query.sortOrder, 'desc', 'поиск CF: порядок');
      eq(req.query.index, '5', 'поиск CF: index');
      eq(req.query.pageSize, '10', 'поиск CF: pageSize');
      eq(req.headers['x-api-key'], 'test-key', 'поиск CF: ключ в заголовке x-api-key');
      check(String(req.headers.accept || '').includes('application/json'), 'поиск CF: accept application/json');
      check(!Object.values(req.query).some((v) => String(v).includes('test-key')), 'поиск CF: ключ не попадает в URL');

      const resDef = await mods.searchMods({ source: 'curseforge', loader: 'fabric', mcVersion: '1.20.1', apiKey: 'test-key' });
      eq(resDef.hits[0].slug, 'jei', 'поиск CF без запроса: результаты есть');
      const reqDef = mock.requests.filter((r) => r.path === '/cf/mods/search').pop();
      eq(reqDef.query.sortField, '6', 'поиск CF без запроса: сортировка по популярности');
      eq(reqDef.query.searchFilter, undefined, 'поиск CF без запроса: searchFilter не передаётся');
      eq(reqDef.query.modLoaderType, '4', 'поиск CF без запроса: Fabric → 4');
      eq(reqDef.query.pageSize, '20', 'поиск CF без запроса: pageSize 20');

      const bySlug = await mods.resolveModEntry({ source: 'curseforge', slug: 'jei' }, { mcVersion: '1.20.1', loader: 'forge', apiKey: 'test-key' });
      eq(bySlug.source, 'curseforge', 'resolve по slug: source');
      eq(bySlug.projectId, '238222', 'resolve по slug: projectId');
      eq(bySlug.slug, 'jei', 'resolve по slug: slug');
      eq(bySlug.title, 'Just Enough Items (JEI)', 'resolve по slug: title из проекта');
      eq(bySlug.author, 'mezz', 'resolve по slug: автор');
      eq(bySlug.iconUrl, base + '/icon.png', 'resolve по slug: иконка');
      eq(bySlug.versionId, '7014280', 'resolve по slug: выбран Forge release 7014280');
      eq(bySlug.versionNumber, 'JEI 1.20.1 Forge 19.24.0.317', 'resolve по slug: versionNumber');
      eq(bySlug.versionName, 'JEI 1.20.1 Forge 19.24.0.317', 'resolve по slug: versionName');
      eq(bySlug.fileName, 'jei-1.20.1-forge-19.24.0.317.jar', 'resolve по slug: fileName');
      eq(bySlug.url, base + '/files/jei-forge.jar', 'resolve по slug: URL из download-url (а не CDN-заглушка)');
      eq(bySlug.sha1, SHA.jeiForge, 'resolve по slug: sha1');
      eq(bySlug.size, BUF.jeiForge.length, 'resolve по slug: размер');
      eq(bySlug.direct, false, 'resolve по slug: direct false');
      eq(bySlug.pageUrl, mods.CURSEFORGE_PAGE + 'jei', 'resolve по slug: pageUrl');

      const slugReq = mock.requests.find((r) => r.path === '/cf/mods/search' && r.query.slug === 'jei');
      check(!!slugReq, 'поиск проекта по slug');
      eq(slugReq.query.gameId, '432', 'поиск проекта: gameId');
      eq(slugReq.query.classId, '6', 'поиск проекта: classId');
      eq(slugReq.query.pageSize, '10', 'поиск проекта: pageSize 10');
      const filesReq = mock.requests.find((r) => r.path === '/cf/mods/238222/files');
      check(!!filesReq, 'запрошен список файлов проекта');
      eq(filesReq.query.pageSize, '50', 'список файлов: pageSize 50');
      eq(filesReq.query.gameVersion, '1.20.1', 'список файлов: gameVersion');
      check(mock.requests.some((r) => r.path === '/cf/mods/238222/files/7014280/download-url'), 'запрошен download-url для 7014280');

      const byId = await mods.resolveModEntry(
        { source: 'curseforge', projectId: '238222', slug: 'jei', title: 'JEI', fileId: '7014281' },
        { mcVersion: '1.20.1', loader: 'fabric', apiKey: 'test-key' }
      );
      eq(byId.versionId, '7014281', 'resolve по fileId: взят ровно 7014281');
      eq(byId.fileName, 'jei-1.20.1-fabric-19.24.0.317.jar', 'resolve по fileId: fabric-файл');
      eq(byId.url, base + '/files/jei-fabric.jar', 'resolve по fileId: download-url');
      eq(byId.sha1, SHA.jeiFabric, 'resolve по fileId: sha1');
      eq(byId.size, BUF.jeiFabric.length, 'resolve по fileId: размер');
      eq(byId.title, 'JEI', 'resolve по fileId: title переданного проекта');
      eq(byId.projectId, '238222', 'resolve по fileId: projectId');
      check(mock.requests.some((r) => r.path === '/cf/mods/238222/files/7014281'), 'точечный запрос файла 7014281');
      check(mock.requests.some((r) => r.path === '/cf/mods/238222/files/7014281/download-url'), 'download-url для 7014281');

      const fabric = await mods.resolveCurseForge({ projectId: '238222', slug: 'jei', title: 'JEI', mcVersion: '1.20.1', loader: 'fabric', apiKey: 'test-key' });
      eq(fabric.versionId, '7014281', 'resolve fabric без fileId: выбран fabric-файл 7014281');
      eq(fabric.fileName, 'jei-1.20.1-fabric-19.24.0.317.jar', 'resolve fabric: имя файла');
      eq(fabric.url, base + '/files/jei-fabric.jar', 'resolve fabric: URL');

      const before = mock.requests.length;
      const direct = await mods.resolveModEntry(
        { source: 'curseforge', slug: 'jei', fileName: 'jei-local.jar', url: 'https://cdn.example/local.jar', sha1: 'e'.repeat(40), title: 'JEI direct' },
        { mcVersion: '1.20.1', loader: 'fabric' }
      );
      eq(direct.direct, true, 'прямой CF-файл: direct true');
      eq(direct.fileName, 'jei-local.jar', 'прямой CF-файл: имя');
      eq(direct.url, 'https://cdn.example/local.jar', 'прямой CF-файл: URL');
      eq(mock.requests.length, before, 'прямой CF-файл не делает сетевых запросов');

      const noFile = await catchReject(mods.resolveCurseForge({ projectId: '238222', slug: 'jei', title: 'JEI', mcVersion: '1.19.4', loader: 'forge', apiKey: 'test-key' }));
      check(!!noFile && /Нет подходящего файла CurseForge/.test(noFile.message) && /1\.19\.4/.test(noFile.message), 'нет файла под 1.19.4 → понятная ошибка');
      check(mock.requests.filter((r) => r.path === '/cf/mods/238222/files').length >= 3, 'после отсутствия файла список запрашивается повторно');

      const missing = await catchReject(mods.resolveCurseForge({ slug: 'missing', mcVersion: '1.20.1', loader: 'forge', apiKey: 'test-key' }));
      check(!!missing && /не найден на CurseForge/.test(missing.message), 'неизвестный slug → «не найден на CurseForge»');
      const badFile = await catchReject(mods.resolveCurseForge({ projectId: '238222', slug: 'jei', title: 'JEI', fileId: '999', mcVersion: '1.20.1', loader: 'forge', apiKey: 'test-key' }));
      check(!!badFile && /Файл CurseForge #999 не найден/.test(badFile.message), 'неизвестный fileId → понятная ошибка');
      const unauth = await catchReject(mods.resolveCurseForge({ slug: 'jei', mcVersion: '1.20.1', loader: 'forge', apiKey: 'wrong-key' }));
      check(!!unauth && unauth.code === 'CF_AUTH', 'resolve с неверным ключом → CF_AUTH');

      const cfReqs = mock.requests.filter((r) => r.path.startsWith('/cf/'));
      check(cfReqs.length >= 8, 'ушло достаточно запросов к CF: ' + cfReqs.length);
      check(cfReqs.every((r) => typeof r.headers['x-api-key'] === 'string' && r.headers['x-api-key'].length > 0), 'каждый запрос к CF подписан x-api-key');
      check(cfReqs.every((r) => !Object.values(r.query).some((v) => String(v).includes('test-key') || String(v).includes('wrong-key'))), 'ключ CF никогда не в query');
    } finally {
      setEnv('NEAR_CLIENT_MODRINTH_API', prevMr);
      setEnv('NEAR_CLIENT_CURSEFORGE_API', prevCf);
      await mock.close();
    }
  });
}
