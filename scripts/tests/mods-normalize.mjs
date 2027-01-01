// Чистые функции провайдеров модов: нормализация, выбор версий и файлов,
// прямые CDN-ссылки, проверка ключа CurseForge. Без сети.
import * as mods from '../../src/main/core/mods.js';
import { catchError } from './mod-mock.mjs';

export async function runNormalizeTests({ group, check, eq }) {
  await group('Моды: нормализация Modrinth', async () => {
    const raw = {
      project_id: 'AANobbMI',
      slug: 'sodium',
      title: 'Sodium',
      description: 'Fast renderer',
      author: 'jellysquid3',
      icon_url: 'https://cdn.example/icon.png',
      downloads: '198400000',
      follows: 4520,
      categories: ['optimization', 'fabric', 'utility', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10', 'c11', 'c12', 'c13', 'c14'],
      versions: Array.from({ length: 70 }, (_, i) => 'v' + i),
      license: { id: 'LGPL-3.0' }
    };
    const hit = mods.normalizeModrinthHit(raw);
    eq(hit.source, 'modrinth', 'источник: modrinth');
    eq(hit.id, 'AANobbMI', 'id из project_id');
    eq(hit.projectId, 'AANobbMI', 'projectId из project_id');
    eq(hit.slug, 'sodium', 'slug');
    eq(hit.title, 'Sodium', 'название');
    eq(hit.author, 'jellysquid3', 'автор');
    eq(hit.downloads, 198400000, 'скачивания приведены к числу');
    eq(hit.follows, 4520, 'подписки');
    eq(hit.categories.length, 12, 'категории ограничены 12');
    eq(hit.versions.length, 60, 'версии ограничены 60');
    eq(hit.iconUrl, 'https://cdn.example/icon.png', 'иконка');
    eq(hit.pageUrl, mods.MODRINTH_PAGE + 'sodium', 'ссылка на страницу мода');
    eq(hit.license, 'LGPL-3.0', 'лицензия из объекта');

    const fallback = mods.normalizeModrinthHit({ id: 'fallback-id', slug: 'fb', license: 'MIT' });
    eq(fallback.id, 'fallback-id', 'id берётся из id, если нет project_id');
    eq(fallback.title, 'fb', 'название падает на slug');
    eq(fallback.license, 'MIT', 'лицензия-строка поддерживается');
    eq(fallback.description, '', 'пустое описание');
    eq(fallback.iconUrl, null, 'иконка по умолчанию null');
    eq(fallback.pageUrl, mods.MODRINTH_PAGE + 'fb', 'ссылка без project_id');
    eq(fallback.categories.length, 0, 'категории по умолчанию пусты');
    check(Array.isArray(fallback.versions) && fallback.versions.length === 0, 'версии по умолчанию пусты');

    const empty = mods.normalizeModrinthHit(null);
    eq(empty.id, '', 'normalizeModrinthHit(null): id пуст');
    eq(empty.title, '', 'normalizeModrinthHit(null): title пуст');
    eq(empty.pageUrl, mods.MODRINTH_PAGE, 'normalizeModrinthHit(null): pageUrl = база');
    eq(empty.downloads, 0, 'normalizeModrinthHit(null): downloads = 0');

    const facetsFabric = mods.modrinthSearchFacets({ loader: 'fabric', mcVersion: '1.20.1' });
    eq(JSON.stringify(facetsFabric), JSON.stringify([['project_type:mod'], ['categories:fabric'], ['versions:1.20.1']]), 'facets: fabric + 1.20.1');
    eq(JSON.stringify(mods.modrinthSearchFacets({ loader: 'quilt', mcVersion: '1.21.1' })), JSON.stringify([['project_type:mod'], ['categories:quilt', 'categories:fabric'], ['versions:1.21.1']]), 'facets: quilt принимает fabric');
    eq(JSON.stringify(mods.modrinthSearchFacets({ loader: 'forge' })), JSON.stringify([['project_type:mod'], ['categories:forge']]), 'facets: forge без версии');
    eq(JSON.stringify(mods.modrinthSearchFacets({ loader: 'neoforge', mcVersion: ' 1.21.1 ' })), JSON.stringify([['project_type:mod'], ['categories:neoforge'], ['versions:1.21.1']]), 'facets: neoforge, версия обрезана');
    eq(JSON.stringify(mods.modrinthSearchFacets({ loader: 'vanilla', mcVersion: '1.20.1' })), JSON.stringify([['project_type:mod'], ['versions:1.20.1']]), 'facets: vanilla без категории загрузчика');
    eq(JSON.stringify(mods.modrinthSearchFacets({ loader: 'unknown' })), JSON.stringify([['project_type:mod']]), 'facets: неизвестный загрузчик игнорируется');
    eq(JSON.stringify(mods.modrinthSearchFacets()), JSON.stringify([['project_type:mod']]), 'facets: пустые опции');

    const ver = (id, loaders, type, date, mc) => ({
      id,
      version_number: id,
      version_type: type,
      date_published: date,
      game_versions: [mc || '1.20.1'],
      loaders,
      files: [{ primary: true, filename: id + '.jar', url: 'https://cdn.example/' + id + '.jar', size: 10, hashes: { sha1: 'a'.repeat(40) } }]
    });
    const versions = [
      ver('forge-9', ['forge'], 'release', '2026-03-01T00:00:00Z'),
      ver('beta-0.7', ['fabric'], 'beta', '2026-04-01T00:00:00Z'),
      ver('rel-0.5', ['fabric'], 'release', '2025-01-01T00:00:00Z'),
      ver('rel-0.6', ['fabric'], 'release', '2026-02-01T00:00:00Z'),
      ver('rel-0.8-mc1211', ['fabric'], 'release', '2026-05-01T00:00:00Z', '1.21.1'),
      ver('quilt-0.6.5', ['quilt'], 'release', '2026-01-15T00:00:00Z'),
      ver('alpha-0.9', ['fabric'], 'alpha', '2026-06-01T00:00:00Z')
    ];
    eq(mods.pickModrinthVersion(versions, { mcVersion: '1.20.1', loader: 'fabric' }).id, 'rel-0.6', 'Fabric 1.20.1: release важнее более свежих beta/alpha');
    eq(mods.pickModrinthVersion(versions, { mcVersion: '1.20.1', loader: 'quilt' }).id, 'quilt-0.6.5', 'Quilt: точный загрузчик важнее даты');
    eq(mods.pickModrinthVersion(versions, { mcVersion: '1.20.1', loader: 'forge' }).id, 'forge-9', 'Forge: выбирается forge-версия');
    eq(mods.pickModrinthVersion(versions, { mcVersion: '1.21.1', loader: 'fabric' }).id, 'rel-0.8-mc1211', 'учитывается версия Minecraft');
    eq(mods.pickModrinthVersion(versions, { mcVersion: '1.20.1', loader: 'fabric', versionId: 'beta-0.7' }).id, 'beta-0.7', 'versionId выбирает конкретную версию');
    eq(mods.pickModrinthVersion(versions, { mcVersion: '1.20.1', loader: 'fabric', versionId: 'missing' }), null, 'неизвестный versionId → null');
    eq(mods.pickModrinthVersion(versions, { mcVersion: '1.19.2', loader: 'fabric' }), null, 'нет версии под 1.19.2 → null');
    eq(mods.pickModrinthVersion([], { mcVersion: '1.20.1' }), null, 'пустой список → null');
    eq(mods.pickModrinthVersion(null, {}), null, 'null вместо списка → null');
    const noFiles = versions.concat([{ id: 'broken', version_type: 'release', date_published: '2027-01-01T00:00:00Z', game_versions: ['1.20.1'], loaders: ['fabric'], files: [] }]);
    eq(mods.pickModrinthVersion(noFiles, { mcVersion: '1.20.1', loader: 'fabric' }).id, 'rel-0.6', 'версии без файлов игнорируются');

    const mainFile = { primary: true, filename: '../../sodium.jar', url: 'https://cdn.example/sodium.jar', size: 1234, hashes: { sha1: 'A'.repeat(40) } };
    const nonPrimary = { primary: false, filename: 'first.jar', url: 'https://cdn.example/first.jar', size: 5 };
    const nv = mods.normalizeModrinthVersion(
      { id: 'ver-1', version_number: '1.2.3', version_type: 'release', name: 'Sodium 1.2.3', files: [nonPrimary, mainFile] },
      { id: 'P1', slug: 'sodium', title: 'Sodium', icon_url: 'https://cdn.example/i.png', author: ['a', 'b'] }
    );
    eq(nv.source, 'modrinth', 'версия: source modrinth');
    eq(nv.projectId, 'P1', 'версия: projectId');
    eq(nv.slug, 'sodium', 'версия: slug');
    eq(nv.title, 'Sodium', 'версия: title');
    eq(nv.author, 'a, b', 'версия: авторы через запятую');
    eq(nv.versionId, 'ver-1', 'версия: versionId');
    eq(nv.versionNumber, '1.2.3', 'версия: номер');
    eq(nv.versionType, 'release', 'версия: тип');
    eq(nv.fileName, 'sodium.jar', 'версия: имя файла очищено от ../');
    eq(nv.url, 'https://cdn.example/sodium.jar', 'версия: URL основного файла');
    eq(nv.size, 1234, 'версия: размер');
    eq(nv.sha1, 'a'.repeat(40), 'версия: sha1 в нижнем регистре');
    eq(nv.direct, false, 'версия: direct = false');
    eq(nv.pageUrl, mods.MODRINTH_PAGE + 'sodium', 'версия: pageUrl');

    const noProj = mods.normalizeModrinthVersion({ id: 'v2', project_id: 'P2', version_number: '2.0', files: [{ primary: true, filename: 'x.jar', url: 'https://cdn.example/x.jar', hashes: { sha1: 'zzz' } }] });
    eq(noProj.projectId, 'P2', 'версия без проекта: projectId из версии');
    eq(noProj.sha1, null, 'некорректный sha1 игнорируется');
    eq(noProj.size, null, 'отсутствующий размер → null');
    eq(noProj.author, '', 'автор по умолчанию пуст');
    eq(noProj.title, 'Мод', 'название по умолчанию «Мод»');
    eq(noProj.versionName, '2.0', 'versionName падает на номер');

    const e1 = catchError(() => mods.normalizeModrinthVersion(null));
    check(!!e1 && /Некорректные данные версии/.test(e1.message), 'null-версия отклоняется');
    const e2 = catchError(() => mods.normalizeModrinthVersion({ id: 'v', files: [] }));
    check(!!e2 && /нет файла для скачивания/.test(e2.message), 'версия без файлов отклоняется');
    const e3 = catchError(() => mods.normalizeModrinthVersion({ id: 'v', files: [{ primary: true, filename: 'x.jar' }] }));
    check(!!e3 && /нет файла для скачивания/.test(e3.message), 'файл без URL отклоняется');
  });

  await group('Моды: нормализация CurseForge', async () => {
    const raw = {
      id: 238222,
      slug: 'jei',
      name: 'Just Enough Items (JEI)',
      summary: 'View items and recipes',
      authors: [{ name: 'mezz' }, { name: '' }, null],
      categories: [{ name: 'Utility' }, { slug: 'map' }, null],
      logo: { thumbnailUrl: 'https://cdn.example/jei.png' },
      downloadCount: '198000000',
      thumbsUpCount: 12000,
      links: { websiteUrl: 'https://www.curseforge.com/minecraft/mc-mods/jei' },
      allowModDistribution: false
    };
    const n = mods.normalizeCurseForgeMod(raw);
    eq(n.source, 'curseforge', 'источник: curseforge');
    eq(n.id, '238222', 'id строкой');
    eq(n.projectId, '238222', 'projectId строкой');
    eq(n.slug, 'jei', 'slug');
    eq(n.title, 'Just Enough Items (JEI)', 'название');
    eq(n.description, 'View items and recipes', 'описание');
    eq(n.author, 'mezz', 'авторы через запятую');
    eq(n.categories.join(','), 'Utility,map', 'категории');
    eq(n.iconUrl, 'https://cdn.example/jei.png', 'иконка из thumbnailUrl');
    eq(n.downloads, 198000000, 'скачивания числом');
    eq(n.follows, 12000, 'лайки');
    eq(n.pageUrl, 'https://www.curseforge.com/minecraft/mc-mods/jei', 'ссылка из links.websiteUrl');
    eq(n.allowModDistribution, false, 'запрет распространения сохранён');

    const d = mods.normalizeCurseForgeMod({ id: 5, slug: 'x', logo: { url: 'https://cdn.example/logo.png' } });
    eq(d.title, 'x', 'название падает на slug');
    eq(d.pageUrl, mods.CURSEFORGE_PAGE + 'x', 'ссылка строится по slug');
    eq(d.iconUrl, 'https://cdn.example/logo.png', 'иконка из logo.url');
    eq(d.allowModDistribution, true, 'распространение разрешено по умолчанию');
    eq(d.author, '', 'автор по умолчанию пуст');
    const empty = mods.normalizeCurseForgeMod(null);
    eq(empty.source, 'curseforge', 'normalizeCurseForgeMod(null): source');
    eq(empty.title, 'Мод', 'normalizeCurseForgeMod(null): title');
    eq(empty.downloads, 0, 'normalizeCurseForgeMod(null): downloads');

    const q = mods.cfSearchQuery({ query: '  JEI  ', mcVersion: '1.20.1', loader: 'fabric', limit: 30, offset: 20 });
    eq(q.get('gameId'), '432', 'поиск CF: gameId 432 (Minecraft)');
    eq(q.get('classId'), '6', 'поиск CF: classId 6 (моды)');
    eq(q.get('gameVersion'), '1.20.1', 'поиск CF: версия игры');
    eq(q.get('modLoaderType'), '4', 'поиск CF: Fabric = 4');
    eq(q.get('searchFilter'), 'JEI', 'поиск CF: строка поиска обрезана');
    eq(q.get('sortField'), '2', 'поиск CF: сортировка по релевантности при запросе');
    eq(q.get('sortOrder'), 'desc', 'поиск CF: по убыванию');
    eq(q.get('index'), '20', 'поиск CF: смещение');
    eq(q.get('pageSize'), '30', 'поиск CF: размер страницы');

    const qForge = mods.cfSearchQuery({ loader: 'forge' });
    eq(qForge.get('modLoaderType'), '1', 'Forge = 1');
    eq(qForge.get('sortField'), '6', 'без запроса — сортировка по популярности');
    eq(qForge.has('searchFilter'), false, 'пустой запрос не передаётся');
    eq(qForge.has('gameVersion'), false, 'без версии игры параметр не передаётся');
    eq(qForge.get('pageSize'), '20', 'размер страницы по умолчанию 20');
    eq(qForge.get('index'), '0', 'смещение по умолчанию 0');
    eq(mods.cfSearchQuery({ loader: 'neoforge' }).get('modLoaderType'), '6', 'NeoForge = 6');
    eq(mods.cfSearchQuery({ loader: 'quilt' }).get('modLoaderType'), '5', 'Quilt = 5');
    eq(mods.cfSearchQuery({ loader: 'vanilla' }).has('modLoaderType'), false, 'vanilla не передаёт modLoaderType');
    eq(mods.cfSearchQuery({ loader: 'unknown' }).has('modLoaderType'), false, 'неизвестный загрузчик не передаётся');
    eq(mods.cfSearchQuery({ limit: 999 }).get('pageSize'), '50', 'размер страницы ограничен 50');
    eq(mods.cfSearchQuery({ limit: 0 }).get('pageSize'), '20', 'нулевой лимит → 20');
    eq(mods.cfSearchQuery({ offset: -5 }).get('index'), '0', 'отрицательное смещение → 0');
    eq(mods.cfSearchQuery({ query: 'x'.repeat(150) }).get('searchFilter').length, 100, 'строка поиска ограничена 100 символами');

    const forgeFile = { fileName: 'a.jar', gameVersions: ['1.20.1', 'Forge'] };
    const fabricFile = { fileName: 'b.jar', gameVersions: ['1.20.1', 'Fabric'] };
    check(mods.cfFileCompatible(forgeFile, '1.20.1', 'forge'), 'Forge-файл подходит Forge');
    check(!mods.cfFileCompatible(forgeFile, '1.20.1', 'neoforge'), 'Forge-файл не подходит NeoForge');
    check(!mods.cfFileCompatible(forgeFile, '1.20.1', 'fabric'), 'Forge-файл не подходит Fabric');
    check(mods.cfFileCompatible(fabricFile, '1.20.1', 'quilt'), 'Quilt принимает Fabric-файлы');
    check(mods.cfFileCompatible(fabricFile, '1.20.1', 'fabric'), 'Fabric-файл подходит Fabric');
    check(!mods.cfFileCompatible(forgeFile, '1.19.2', 'forge'), 'несовпадение версии Minecraft отклоняется');
    check(mods.cfFileCompatible({ fileName: 'no-labels.jar', gameVersions: ['1.20.1'] }, '1.20.1', 'forge'), 'файл без меток загрузчика не отбрасывается');
    check(mods.cfFileCompatible(forgeFile, '1.20.1', 'vanilla'), 'vanilla игнорирует загрузчик');
    check(mods.cfFileCompatible(forgeFile, '1.20.1', ''), 'пустой загрузчик игнорирует метки');
    check(!mods.cfFileCompatible({ fileName: '' }, '1.20.1', 'forge'), 'файл без имени отклоняется');
    check(!mods.cfFileCompatible(null, '1.20.1', 'forge'), 'null-файл отклоняется');

    eq(mods.pickCfSha1([{ algo: 2, value: 'a'.repeat(40) }, { algo: 1, value: 'B'.repeat(40) }]), 'b'.repeat(40), 'SHA-1 (algo=1) выбирается и нормализуется');
    eq(mods.pickCfSha1([{ algo: 1, value: 'xyz' }]), null, 'некорректный SHA-1 отклоняется');
    eq(mods.pickCfSha1([{ algo: 2, value: 'a'.repeat(40) }]), null, 'другие алгоритмы игнорируются');
    eq(mods.pickCfSha1(null), null, 'нет hashes → null');
    eq(mods.pickCfSha1([{ algo: 1, value: 'z'.repeat(40) }]), null, 'не-hex SHA-1 отклоняется');

    const files = [
      { id: 10, fileName: 'a-1.20.1-forge.jar', releaseType: 2, fileDate: '2026-05-01T00:00:00Z', gameVersions: ['1.20.1', 'Forge'] },
      { id: 11, fileName: 'b-1.20.1-forge.jar', releaseType: 1, fileDate: '2025-05-01T00:00:00Z', gameVersions: ['1.20.1', 'Forge'] },
      { id: 12, fileName: 'c-1.20.1-forge.jar', releaseType: 1, fileDate: '2026-01-01T00:00:00Z', gameVersions: ['1.20.1', 'Forge'] },
      { id: 13, fileName: 'd-1.20.1-fabric.jar', releaseType: 1, fileDate: '2026-09-01T00:00:00Z', gameVersions: ['1.20.1', 'Fabric'] }
    ];
    eq(mods.pickCurseForgeFile(files, { mcVersion: '1.20.1', loader: 'forge' }).id, 12, 'Forge: release важнее более свежей beta');
    eq(mods.pickCurseForgeFile(files, { mcVersion: '1.20.1', loader: 'fabric' }).id, 13, 'Fabric: выбирается fabric-файл');
    eq(mods.pickCurseForgeFile(files, { mcVersion: '1.20.1', loader: 'forge', fileId: 10 }).id, 10, 'точный fileId имеет приоритет');
    eq(mods.pickCurseForgeFile(files, { mcVersion: '1.20.1', loader: 'forge', fileId: 13 }).id, 12, 'несовместимый fileId игнорируется');
    eq(mods.pickCurseForgeFile(files, { mcVersion: '1.20.1', loader: 'forge', fileId: 999 }).id, 12, 'неизвестный fileId → обычный выбор');
    eq(mods.pickCurseForgeFile(files, { mcVersion: '1.19.2', loader: 'forge' }), null, 'нет файла под 1.19.2 → null');
    eq(mods.pickCurseForgeFile([], { mcVersion: '1.20.1', loader: 'forge' }), null, 'пустой список → null');
    eq(mods.pickCurseForgeFile(null, { mcVersion: '1.20.1', loader: 'forge' }), null, 'null-список → null');

    const cfFile = { id: 7014280, displayName: 'JEI 1.20.1 Forge 19.24.0.317', fileName: 'jei-1.20.1-forge-19.24.0.317.jar', fileLength: 12345, hashes: [{ algo: 1, value: 'C'.repeat(40) }], releaseType: 1 };
    const proj = { id: 238222, slug: 'jei', title: 'Just Enough Items (JEI)' };
    const nf = mods.normalizeCurseForgeFile(cfFile, proj);
    eq(nf.source, 'curseforge', 'файл: source');
    eq(nf.projectId, '238222', 'файл: projectId');
    eq(nf.slug, 'jei', 'файл: slug');
    eq(nf.title, 'Just Enough Items (JEI)', 'файл: title');
    eq(nf.versionId, '7014280', 'файл: versionId строкой');
    eq(nf.versionNumber, 'JEI 1.20.1 Forge 19.24.0.317', 'файл: versionNumber из displayName');
    eq(nf.fileName, 'jei-1.20.1-forge-19.24.0.317.jar', 'файл: fileName');
    eq(nf.url, 'https://edge.forgecdn.net/files/7014/280/jei-1.20.1-forge-19.24.0.317.jar', 'файл: CDN-ссылка по умолчанию');
    eq(nf.sha1, 'c'.repeat(40), 'файл: sha1 в нижнем регистре');
    eq(nf.size, 12345, 'файл: размер');
    eq(nf.direct, false, 'файл: direct = false');
    eq(nf.pageUrl, mods.CURSEFORGE_PAGE + 'jei', 'файл: pageUrl');
    eq(nf.iconUrl, null, 'файл: иконка по умолчанию null');

    const withDl = mods.normalizeCurseForgeFile(Object.assign({}, cfFile, { downloadUrl: 'https://cdn.example/direct.jar', fileName: '../../evil/jei.jar' }), proj, 'https://cdn.example/final.jar');
    eq(withDl.url, 'https://cdn.example/final.jar', 'URL override важнее downloadUrl');
    eq(withDl.fileName, 'jei.jar', 'имя файла очищено от пути');
    eq(mods.normalizeCurseForgeFile(Object.assign({}, cfFile, { downloadUrl: 'https://cdn.example/direct.jar' }), proj).url, 'https://cdn.example/direct.jar', 'downloadUrl используется без override');
    const rawName = mods.normalizeCurseForgeFile(Object.assign({}, cfFile, { downloadUrl: '', fileName: '../../evil/jei.jar' }), proj);
    check(rawName.url.startsWith('https://edge.forgecdn.net/files/7014/280/'), 'CDN-ссылка строится и для «грязного» имени');
    check(!!catchError(() => mods.normalizeCurseForgeFile(null, proj)), 'null-файл отклоняется');
    check(!!catchError(() => mods.normalizeCurseForgeFile({ id: 1 }, proj)), 'файл без fileName отклоняется');

    const direct = mods.directModFile({
      source: 'curseforge', slug: 'jei', projectId: '238222', fileId: '7014280',
      fileName: 'sub/dir/JEI.jar', url: 'https://cdn.example/JEI.jar', sha1: 'D'.repeat(40),
      size: '1512834', title: 'JEI', versionId: '7014280'
    });
    check(!!direct, 'прямой файл распознан');
    eq(direct.source, 'curseforge', 'прямой файл: source');
    eq(direct.direct, true, 'прямой файл: direct = true');
    eq(direct.fileName, 'JEI.jar', 'прямой файл: имя очищено от пути');
    eq(direct.sha1, 'd'.repeat(40), 'прямой файл: sha1 в нижнем регистре');
    eq(direct.size, 1512834, 'прямой файл: размер числом');
    eq(direct.versionId, '7014280', 'прямой файл: versionId из fileId');
    eq(direct.title, 'JEI', 'прямой файл: title');
    eq(direct.url, 'https://cdn.example/JEI.jar', 'прямой файл: URL');
    eq(direct.projectId, '238222', 'прямой файл: projectId');
    eq(mods.directModFile({ fileName: 'a.jar', url: 'https://cdn.example/a.jar' }).source, 'curseforge', 'без source прямой файл считается CurseForge');
    eq(mods.directModFile({ source: 'modrinth', fileName: 'a.jar', url: 'https://cdn.example/a.jar' }).source, 'modrinth', 'source modrinth сохраняется');
    eq(mods.directModFile({ source: 'modrinth', fileName: 'a.jar', url: 'https://cdn.example/a.jar' }).sha1, null, 'отсутствующий sha1 → null');
    eq(mods.directModFile({ source: 'modrinth', fileName: 'a.jar', url: 'x' }).sha1, null, 'некорректный sha1 → null');
    eq(mods.directModFile({ fileName: 'a.jar', url: 'https://cdn.example/a.jar' }).title, 'Мод', 'название по умолчанию');
    eq(mods.directModFile({ fileName: 'a.jar' }), null, 'без URL не прямой файл');
    eq(mods.directModFile({ url: 'https://cdn.example/a.jar' }), null, 'без fileName не прямой файл');
    eq(mods.directModFile(null), null, 'null не прямой файл');

    eq(mods.cfCdnUrl(7014280, 'jei-1.20.1-forge-19.24.0.317.jar'), 'https://edge.forgecdn.net/files/7014/280/jei-1.20.1-forge-19.24.0.317.jar', 'cfCdnUrl: корректный путь');
    eq(mods.cfCdnUrl(7014280, 'JEI Test 1.20.1.jar'), 'https://edge.forgecdn.net/files/7014/280/JEI%20Test%201.20.1.jar', 'cfCdnUrl: пробелы кодируются');
    check(!!catchError(() => mods.cfCdnUrl(0, 'x.jar')), 'cfCdnUrl: id 0 отклоняется');
    check(!!catchError(() => mods.cfCdnUrl('abc', 'x.jar')), 'cfCdnUrl: нечисловой id отклоняется');
    check(!!catchError(() => mods.cfCdnUrl(-5, 'x.jar')), 'cfCdnUrl: отрицательный id отклоняется');

    eq(mods.requireCurseForgeKey('  test-key  '), 'test-key', 'ключ CF обрезается');
    const k1 = catchError(() => mods.requireCurseForgeKey(''));
    check(!!k1 && k1.code === 'CF_KEY_REQUIRED', 'пустой ключ CF → CF_KEY_REQUIRED');
    check(!!k1 && /console\.curseforge\.com/.test(k1.message), 'подсказка где взять ключ CF');
    const k2 = catchError(() => mods.requireCurseForgeKey('   '));
    check(!!k2 && k2.code === 'CF_KEY_REQUIRED', 'пробельный ключ CF → CF_KEY_REQUIRED');
    const k3 = catchError(() => mods.requireCurseForgeKey(null));
    check(!!k3 && k3.code === 'CF_KEY_REQUIRED', 'null-ключ CF → CF_KEY_REQUIRED');
    eq(mods.cfError('CF_AUTH', 'msg').code, 'CF_AUTH', 'cfError выставляет code');
  });
}
