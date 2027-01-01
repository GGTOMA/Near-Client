// Установка модов: installMods (файлы, коллизии, ошибки, пути) и Manager
// (ключ CurseForge из настроек/окружения, поиск, установка одним модом, события).
import fs from 'node:fs';
import path from 'node:path';
import { createPaths } from '../../src/main/core/paths.js';
import { installMods } from '../../src/main/core/modinstaller.js';
import { Manager } from '../../src/main/manager.js';
import { createModMock, BUF, SHA, catchError, catchReject, waitTask } from './mod-mock.mjs';

function setEnv(key, value) {
  if (value == null) delete process.env[key];
  else process.env[key] = value;
}

function readFile(file) {
  try { return fs.readFileSync(file); } catch { return null; }
}

export async function runInstallTests({ group, check, eq, rootDir }) {
  await group('Моды: installMods — прямые ссылки, API и ошибки', async () => {
    const mock = createModMock();
    const prevMr = process.env.NEAR_CLIENT_MODRINTH_API;
    const prevCf = process.env.NEAR_CLIENT_CURSEFORGE_API;
    try {
      const base = await mock.listen();
      process.env.NEAR_CLIENT_MODRINTH_API = base + '/mr';
      process.env.NEAR_CLIENT_CURSEFORGE_API = base + '/cf';
      const paths = createPaths(path.join(rootDir, 'mods-install'));
      const ctx = { paths };
      const instance = { id: 'fabric-1.20.1-install', name: 'Fabric 1.20.1', mcVersion: '1.20.1', loader: 'fabric', loaderVersion: '0.16.5', versionId: '', installed: true };
      const reporter = {
        phases: [],
        progress: [],
        last: null,
        phase(label, a, b) { this.phases.push(label); this.range = [a, b]; },
        set(frac, bytes, total) { this.last = { frac, bytes, total }; this.progress.push(frac); }
      };

      const entries = [
        { source: 'modrinth', slug: 'sodium', projectId: 'AANobbMI', title: 'Sodium Direct', fileName: 'sodium-direct.jar', url: base + '/files/sodium-release.jar', size: BUF.sodium.length, sha1: SHA.sodium },
        { source: 'curseforge', slug: 'jei', projectId: '238222', title: 'JEI Direct', fileId: '7014281', fileName: 'jei-direct.jar', url: base + '/files/jei-forge.jar', size: BUF.jeiForge.length, sha1: SHA.jeiForge },
        { source: 'modrinth', slug: 'lithium', title: 'Lithium' },
        { source: 'curseforge', projectId: '238222', slug: 'jei', title: 'JEI', fileId: '7014281' },
        { source: 'modrinth', slug: 'sodium', projectId: 'AANobbMI', title: 'Sodium Duplicate', fileName: 'sodium-direct.jar', url: base + '/files/sodium-release.jar', size: BUF.sodium.length, sha1: SHA.sodium },
        { source: 'modrinth', slug: 'missing', title: 'Missing mod', fileName: 'missing.jar', url: base + '/files/missing.jar' },
        { source: 'modrinth', slug: 'corrupt', title: 'Corrupt mod', fileName: 'corrupt.jar', url: base + '/files/corrupt.jar', size: BUF.corrupt.length, sha1: '0'.repeat(40) }
      ];

      const res = await installMods(ctx, instance, reporter, undefined, [0, 100], entries, { apiKey: 'test-key', concurrency: 3 });
      eq(res.total, 7, 'всего модов в плане');
      eq(res.installedCount, 5, 'установлено 5 из 7');
      eq(res.failed.length, 2, 'провалено 2');
      eq(res.installed.map((x) => x.index).join(','), '0,1,2,3,4', 'установленные отсортированы по исходному порядку');
      eq(res.installed.map((x) => x.fileName).join(','), 'sodium-direct.jar,jei-direct.jar,lithium-0.16.jar,jei-1.20.1-fabric-19.24.0.317.jar,sodium-direct-2.jar', 'имена файлов и разрешение коллизии');
      eq(res.installed[0].direct, true, 'прямой Modrinth: direct true');
      eq(res.installed[1].direct, true, 'прямой CurseForge: direct true');
      eq(res.installed[2].direct, false, 'Modrinth из API: direct false');
      eq(res.installed[2].versionNumber, '0.16.0', 'Modrinth из API: версия');
      eq(res.installed[2].source, 'modrinth', 'Modrinth из API: source');
      eq(res.installed[3].direct, false, 'CurseForge из API: direct false');
      eq(res.installed[3].source, 'curseforge', 'CurseForge из API: source');
      eq(res.installed[3].versionNumber, 'JEI 1.20.1 Fabric 19.24.0.317', 'CurseForge из API: версия');
      eq(res.installed[4].direct, true, 'дубль: direct true');
      eq(res.installed[1].slug, 'jei', 'прямой CF: slug сохранён');
      eq(res.failed[0].slug, 'missing', 'провал №1: slug');
      eq(res.failed[0].title, 'Missing mod', 'провал №1: title');
      eq(res.failed[0].source, 'modrinth', 'провал №1: source');
      check(/404/.test(res.failed[0].error), 'провал №1: ошибка 404 (' + res.failed[0].error.slice(0, 80) + ')');
      eq(res.failed[1].slug, 'corrupt', 'провал №2: slug');
      eq(res.failed[1].title, 'Corrupt mod', 'провал №2: title');
      check(/Не удалось скачать/.test(res.failed[1].error) && /сумм/.test(res.failed[1].error), 'провал №2: несовпадение контрольной суммы (' + res.failed[1].error.slice(0, 110) + ')');
      check(!fs.existsSync(path.join(res.modsDir, 'missing.jar')), 'недокачанный файл не остаётся на диске');
      check(!fs.existsSync(path.join(res.modsDir, 'corrupt.jar')), 'битый файл не остаётся на диске');
      check(!fs.existsSync(path.join(res.modsDir, '.') + path.sep + 'corrupt.jar.part'), 'временных .part не осталось');

      eq(res.modsDir, path.join(paths.instanceDir(instance.id), 'mods'), 'папка модов — <instanceDir>/mods');
      const jars = fs.readdirSync(res.modsDir).filter((f) => f.endsWith('.jar')).sort();
      eq(jars.join(','), ['jei-1.20.1-fabric-19.24.0.317.jar', 'jei-direct.jar', 'lithium-0.16.jar', 'sodium-direct-2.jar', 'sodium-direct.jar'].join(','), 'в папке ровно 5 jar-файлов');
      check(BUF.sodium.equals(readFile(path.join(res.modsDir, 'sodium-direct.jar'))), 'содержимое sodium-direct.jar совпадает');
      check(BUF.sodium.equals(readFile(path.join(res.modsDir, 'sodium-direct-2.jar'))), 'содержимое sodium-direct-2.jar совпадает');
      check(BUF.jeiForge.equals(readFile(path.join(res.modsDir, 'jei-direct.jar'))), 'содержимое jei-direct.jar совпадает');
      check(BUF.lithium.equals(readFile(path.join(res.modsDir, 'lithium-0.16.jar'))), 'содержимое lithium-0.16.jar совпадает');
      check(BUF.jeiFabric.equals(readFile(path.join(res.modsDir, 'jei-1.20.1-fabric-19.24.0.317.jar'))), 'содержимое JEI Fabric совпадает');

      check(reporter.phases.includes('Получение данных о модах'), 'фаза получения данных');
      check(reporter.phases.includes('Скачивание модов'), 'фаза скачивания');
      eq(reporter.phases[reporter.phases.length - 1], 'Скачивание модов', 'последняя фаза — скачивание');
      check(reporter.progress.length > 2, 'прогресс обновлялся (' + reporter.progress.length + ')');
      check(reporter.last && reporter.last.frac === 1 && reporter.last.bytes === (BUF.sodium.length * 2 + BUF.jeiForge.length + BUF.lithium.length + BUF.jeiFabric.length + BUF.corrupt.length), 'итоговый прогресс 100% и суммарные байты');
      check(reporter.progress.every((f) => f >= 0 && f <= 1), 'прогресс всегда в [0,1]');

      check(mock.requests.some((r) => r.path === '/mr/project/lithium'), 'Modrinth API: запрошен проект lithium');
      check(mock.requests.some((r) => r.path === '/cf/mods/238222/files/7014281'), 'CurseForge API: запрошен файл 7014281');
      const cfReqs = mock.requests.filter((r) => r.path.startsWith('/cf/'));
      check(cfReqs.length > 0 && cfReqs.every((r) => r.headers['x-api-key'] === 'test-key'), 'все запросы CurseForge подписаны ключом');
      check(mock.requests.some((r) => r.path === '/files/missing.jar'), 'была попытка скачать отсутствующий файл');
      check(mock.requests.some((r) => r.path === '/files/corrupt.jar'), 'была попытка скачать файл с неверной суммой');

      // Пустой список: фаза «Моды не требуются» и отсутствие ошибок.
      const reporterEmpty = { phases: [], last: null, phase(l) { this.phases.push(l); }, set(f) { this.last = f; } };
      const empty = await installMods(ctx, { id: 'empty-mods', mcVersion: '1.20.1', loader: 'fabric' }, reporterEmpty, undefined, [0, 100], []);
      eq(empty.total, 0, 'пустой список: total 0');
      eq(empty.installedCount, 0, 'пустой список: ничего не установлено');
      check(reporterEmpty.phases.includes('Моды не требуются'), 'пустой список: фаза «Моды не требуются»');
      eq(reporterEmpty.last, 1, 'пустой список: прогресс 100%');

      // tolerate=false: ошибка скачивания валит установку.
      const pathsTol = createPaths(path.join(rootDir, 'mods-install-tol'));
      const tolInst = { id: 'tol-1', name: 'Tol', mcVersion: '1.20.1', loader: 'fabric' };
      const dlErr = await catchReject(installMods({ paths: pathsTol }, tolInst, null, undefined, [0, 100], [
        { source: 'modrinth', slug: 'corrupt', title: 'Corrupt one', fileName: 'corrupt.jar', url: base + '/files/corrupt.jar', size: BUF.corrupt.length, sha1: '0'.repeat(40) }
      ], { tolerate: false }));
      check(!!dlErr && /Не удалось скачать мод/.test(dlErr.message) && /Corrupt one/.test(dlErr.message) && /сумм/.test(dlErr.message), 'tolerate=false: ошибка скачивания отклоняет установку (' + (dlErr && dlErr.message.slice(0, 100)) + ')');

      const resolveErr = await catchReject(installMods({ paths: pathsTol }, tolInst, null, undefined, [0, 100], [
        { source: 'modrinth', slug: 'nope', title: 'Nope mod' }
      ], { tolerate: false, apiKey: 'test-key' }));
      check(!!resolveErr && /Не удалось получить мод/.test(resolveErr.message) && /Nope mod/.test(resolveErr.message), 'tolerate=false: ошибка получения данных отклоняет установку (' + (resolveErr && resolveErr.message.slice(0, 100)) + ')');

      // Защита от path traversal в имени файла прямого мода.
      const evil = await installMods({ paths: pathsTol }, tolInst, null, undefined, [0, 100], [
        { source: 'curseforge', slug: 'evil', title: 'Evil', fileName: '..\\..\\evil.jar', url: base + '/files/jei-forge.jar', size: BUF.jeiForge.length, sha1: SHA.jeiForge }
      ], { apiKey: 'test-key' });
      eq(evil.installedCount, 1, 'path traversal: мод установлен');
      eq(evil.installed[0].fileName, 'evil.jar', 'path traversal: имя очищено до evil.jar');
      check(fs.existsSync(path.join(evil.modsDir, 'evil.jar')), 'path traversal: файл лежит внутри mods');
      check(!fs.existsSync(path.join(rootDir, 'evil.jar')) && !fs.existsSync(path.join(rootDir, 'mods-install-tol', 'evil.jar')), 'path traversal: за пределы папки сборки ничего не записано');
    } finally {
      setEnv('NEAR_CLIENT_MODRINTH_API', prevMr);
      setEnv('NEAR_CLIENT_CURSEFORGE_API', prevCf);
      await mock.close();
    }
  });

  await group('Моды: Manager — ключ, поиск, установка и события', async () => {
    const mock = createModMock();
    const prevMr = process.env.NEAR_CLIENT_MODRINTH_API;
    const prevCf = process.env.NEAR_CLIENT_CURSEFORGE_API;
    const prevKey = process.env.CURSEFORGE_API_KEY;
    const events = [];
    let m = null;
    try {
      const base = await mock.listen();
      process.env.NEAR_CLIENT_MODRINTH_API = base + '/mr';
      process.env.NEAR_CLIENT_CURSEFORGE_API = base + '/cf';
      delete process.env.CURSEFORGE_API_KEY;
      m = new Manager({ dataDir: path.join(rootDir, 'manager-mods'), appVersion: '1.0.0', platform: process.platform, emit: (ev) => events.push(ev) });
      await m.init();

      let state = m.getState();
      eq(state.integrations.curseforge.configured, false, 'без ключа: configured false');
      eq(state.integrations.curseforge.keyFromEnv, false, 'без ключа: keyFromEnv false');
      eq(m.settings.curseforgeApiKey, '', 'без ключа: настройка пуста');

      const before = mock.requests.length;
      const noKey = await catchReject(m.searchMods({ source: 'curseforge', query: 'jei' }));
      check(!!noKey && noKey.code === 'CF_KEY_REQUIRED', 'Manager.searchMods CF без ключа → CF_KEY_REQUIRED');
      eq(mock.requests.length, before, 'без ключа Manager не шлёт запросов в CF');

      const mr = await m.searchMods({ source: 'modrinth', query: 'sodium', mcVersion: '1.20.1', loader: 'fabric', limit: 5, offset: 2 });
      eq(mr.hits.length, 2, 'Manager: поиск Modrinth работает без ключа');
      eq(mr.hits[0].slug, 'sodium', 'Manager: поиск Modrinth — Sodium');
      const mrReq = mock.requests[mock.requests.length - 1];
      eq(mrReq.path, '/mr/search', 'Manager: запрос ушёл в Modrinth');
      eq(mrReq.query.limit, '5', 'Manager: limit передан');
      eq(mrReq.query.offset, '2', 'Manager: offset передан');
      eq(mrReq.query.query, 'sodium', 'Manager: query передан');
      check(mrReq.headers['x-api-key'] === undefined, 'Manager: Modrinth без x-api-key');
      eq(mrReq.query.facets, JSON.stringify([['project_type:mod'], ['categories:fabric'], ['versions:1.20.1']]), 'Manager: facets сформированы');

      // Ключ из переменной окружения.
      process.env.CURSEFORGE_API_KEY = 'env-key';
      state = m.getState();
      eq(state.integrations.curseforge.configured, true, 'env-ключ: configured true');
      eq(state.integrations.curseforge.keyFromEnv, true, 'env-ключ: keyFromEnv true');
      check(!JSON.stringify(state.integrations).includes('env-key'), 'env-ключ не попадает в integrations');
      const envRes = await m.searchMods({ source: 'curseforge', query: 'jei', mcVersion: '1.20.1', loader: 'forge' });
      eq(envRes.hits[0].slug, 'jei', 'env-ключ: поиск CF работает');
      eq(mock.requests[mock.requests.length - 1].headers['x-api-key'], 'env-key', 'env-ключ: передан в x-api-key');
      eq(mock.requests[mock.requests.length - 1].query.pageSize, '18', 'Manager: размер страницы CF по умолчанию 18');

      // Ключ из настроек (обрезка пробелов, приоритет над env, персистентность).
      const upd = m.updateSettings({ curseforgeApiKey: '  cf-test-key  ' });
      eq(upd.curseforgeApiKey, 'cf-test-key', 'updateSettings: ключ обрезан');
      eq(m.settings.curseforgeApiKey, 'cf-test-key', 'updateSettings: ключ сохранён в памяти');
      state = m.getState();
      eq(state.integrations.curseforge.configured, true, 'ключ из настроек: configured true');
      eq(state.integrations.curseforge.keyFromEnv, false, 'ключ из настроек: keyFromEnv false (приоритет над env)');
      check(!JSON.stringify(state.integrations).includes('cf-test-key'), 'ключ из настроек не попадает в integrations');
      const persisted = JSON.parse(fs.readFileSync(m.paths.settings, 'utf8'));
      eq(persisted.curseforgeApiKey, 'cf-test-key', 'ключ персистентно записан в settings.json');
      await m.searchMods({ source: 'curseforge', query: 'jei', mcVersion: '1.20.1', loader: 'fabric' });
      const lastCf = mock.requests.filter((r) => r.path === '/cf/mods/search').pop();
      eq(lastCf.headers['x-api-key'], 'cf-test-key', 'ключ настроек используется в запросе');
      eq(lastCf.query.modLoaderType, '4', 'Fabric в запросе Manager → modLoaderType 4');

      m.updateSettings({ curseforgeApiKey: '' });
      state = m.getState();
      eq(state.integrations.curseforge.configured, true, 'пустые настройки + env: configured true');
      eq(state.integrations.curseforge.keyFromEnv, true, 'пустые настройки + env: keyFromEnv true');
      delete process.env.CURSEFORGE_API_KEY;
      state = m.getState();
      eq(state.integrations.curseforge.configured, false, 'без ключа после очистки: configured false');
      eq(state.integrations.curseforge.keyFromEnv, false, 'без ключа после очистки: keyFromEnv false');
      m.updateSettings({ curseforgeApiKey: 'cf-test-key' });

      // Фейковая установленная сборка с Fabric.
      const inst = {
        id: 'inst-test', name: 'Тестовая сборка', mcVersion: '1.20.1', loader: 'fabric', loaderVersion: '0.16.5',
        versionId: '', installed: true, installing: false, mods: [], modsInstalled: 0, modWarnings: [], userMods: []
      };
      m.instances.set(inst.id, inst);

      // Синхронные проверки installMod.
      const eUnknown = catchError(() => m.installMod('nope', { source: 'modrinth', slug: 'x' }));
      check(!!eUnknown && /Сборка не найдена/.test(eUnknown.message), 'installMod: неизвестная сборка');
      const eInstalling = catchError(() => { inst.installing = true; try { return m.installMod(inst.id, { source: 'modrinth', slug: 'x' }); } finally { inst.installing = false; } });
      check(!!eInstalling && /ещё устанавливается/.test(eInstalling.message), 'installMod: сборка ещё устанавливается');
      const eNotInstalled = catchError(() => { inst.installed = false; try { return m.installMod(inst.id, { source: 'modrinth', slug: 'x' }); } finally { inst.installed = true; } });
      check(!!eNotInstalled && /Сначала установите сборку/.test(eNotInstalled.message), 'installMod: сборка не установлена');
      const eVanilla = catchError(() => { inst.loader = 'vanilla'; try { return m.installMod(inst.id, { source: 'modrinth', slug: 'x' }); } finally { inst.loader = 'fabric'; } });
      check(!!eVanilla && /только в сборки с загрузчиком/.test(eVanilla.message), 'installMod: vanilla-сборка отклоняется');
      const eNoMod = catchError(() => m.installMod(inst.id, null));
      check(!!eNoMod && /Не выбран мод/.test(eNoMod.message), 'installMod: null-мод отклоняется');
      const eNoSlug = catchError(() => m.installMod(inst.id, { source: 'modrinth' }));
      check(!!eNoSlug && /Не выбран мод/.test(eNoSlug.message), 'installMod: мод без slug/projectId отклоняется');
      eq(m.listTasks().length, 0, 'валидация не создаёт задач');

      // Установка мода Modrinth через Manager.
      const r1 = m.installMod(inst.id, { source: 'modrinth', slug: 'lithium', title: 'Lithium', iconUrl: base + '/icon.png' });
      eq(r1.instanceId, 'inst-test', 'installMod: instanceId');
      eq(r1.task.kind, 'mods', 'installMod: kind mods');
      eq(r1.task.title, 'Мод: Lithium', 'installMod: стартовый заголовок задачи');
      eq(r1.task.subtitle, 'Тестовая сборка · Minecraft 1.20.1', 'installMod: подзаголовок');
      eq(r1.task.status, 'running', 'installMod: задача сразу running');
      eq(m.listTasks().length, 1, 'installMod: задача появилась в списке');
      const done1 = await waitTask(m, r1.task.id, 12000);
      eq(done1.status, 'done', 'Modrinth: задача завершена успешно');
      eq(done1.stage, 'Мод установлен', 'Modrinth: стадия «Мод установлен»');
      eq(done1.title, 'Мод: Lithium', 'Modrinth: заголовок уточнён после resolve');
      check(/Тестовая сборка · Minecraft 1\.20\.1 · 0\.16\.0/.test(done1.subtitle), 'Modrinth: подзаголовок с версией мода (' + done1.subtitle + ')');
      eq(inst.userMods.length, 1, 'Modrinth: userMods пополнен');
      eq(inst.userMods[0].source, 'modrinth', 'Modrinth: userMods.source');
      eq(inst.userMods[0].slug, 'lithium', 'Modrinth: userMods.slug');
      eq(inst.userMods[0].title, 'Lithium', 'Modrinth: userMods.title');
      eq(inst.userMods[0].fileName, 'lithium-0.16.jar', 'Modrinth: userMods.fileName');
      const modsDir = path.join(m.paths.instanceDir(inst.id), 'mods');
      check(BUF.lithium.equals(readFile(path.join(modsDir, 'lithium-0.16.jar'))), 'Modrinth: файл lithium-0.16.jar на диске с верным содержимым');
      const toast1 = events.filter((e) => e.type === 'toast').pop();
      check(!!toast1 && toast1.level === 'success' && /Мод «Lithium» установлен в «Тестовая сборка»/.test(toast1.message), 'Modrinth: успешный тост');
      eq(m.listTasks().filter((t) => t.status === 'running').length, 0, 'после установки нет зависших running-задач');

      // Установка мода CurseForge через Manager (ключ из настроек).
      const beforeCfInstall = mock.requests.length;
      const r2 = m.installMod(inst.id, { source: 'curseforge', slug: 'jei', projectId: '238222', title: 'JEI' });
      eq(r2.task.title, 'Мод: JEI', 'CF: стартовый заголовок');
      const done2 = await waitTask(m, r2.task.id, 16000);
      eq(done2.status, 'done', 'CF: задача завершена успешно');
      eq(done2.stage, 'Мод установлен', 'CF: стадия');
      eq(done2.title, 'Мод: JEI', 'CF: заголовок уточнён после resolve (title переданного проекта)');
      check(/JEI 1\.20\.1 Fabric 19\.24\.0\.317/.test(done2.subtitle), 'CF: подзаголовок с версией файла (' + done2.subtitle + ')');
      eq(inst.userMods.length, 2, 'CF: userMods пополнен вторым модом');
      eq(inst.userMods[1].source, 'curseforge', 'CF: userMods.source');
      eq(inst.userMods[1].slug, 'jei', 'CF: userMods.slug');
      eq(inst.userMods[1].fileName, 'jei-1.20.1-fabric-19.24.0.317.jar', 'CF: userMods.fileName');
      check(BUF.jeiFabric.equals(readFile(path.join(modsDir, 'jei-1.20.1-fabric-19.24.0.317.jar'))), 'CF: файл JEI Fabric на диске с верным содержимым');
      const cfInstallReqs = mock.requests.slice(beforeCfInstall).filter((r) => r.path.startsWith('/cf/'));
      check(cfInstallReqs.length > 0 && cfInstallReqs.every((r) => r.headers['x-api-key'] === 'cf-test-key'), 'CF: установка использует ключ из настроек');
      const toast2 = events.filter((e) => e.type === 'toast').pop();
      check(!!toast2 && toast2.level === 'success' && /Мод «JEI» установлен в «Тестовая сборка»/.test(toast2.message), 'CF: успешный тост');

      // Ошибка CurseForge: проект без подходящих файлов.
      const r3 = m.installMod(inst.id, { source: 'curseforge', projectId: '999999', slug: 'jei', title: 'Bad CF' });
      const done3 = await waitTask(m, r3.task.id, 16000);
      eq(done3.status, 'error', 'CF-ошибка: задача завершена со статусом error');
      eq(done3.stage, 'Ошибка', 'CF-ошибка: стадия «Ошибка»');
      check(/Нет подходящего файла CurseForge/.test(done3.error || '') && /Bad CF/.test(done3.error || ''), 'CF-ошибка: понятный текст (' + String(done3.error).slice(0, 120) + ')');
      eq(inst.userMods.length, 2, 'CF-ошибка: userMods не изменился');
      check(!fs.existsSync(path.join(modsDir, 'jei-1.20.1-forge-19.24.0.317.jar')), 'CF-ошибка: лишний файл не скачан');
      const toast3 = events.filter((e) => e.type === 'toast').pop();
      check(!!toast3 && toast3.level === 'error' && /Не удалось установить мод: /.test(toast3.message), 'CF-ошибка: тост об ошибке');
      eq(m.listTasks().filter((t) => t.status === 'running').length, 0, 'CF-ошибка: нет зависших running-задач');
      eq(m.listTasks().length, 3, 'всего три задачи установки модов');
      const persistedInst = JSON.parse(fs.readFileSync(m.paths.instancesIndex, 'utf8')).instances.find((i) => i.id === inst.id);
      check(!!persistedInst && Array.isArray(persistedInst.userMods) && persistedInst.userMods.length === 2, 'userMods персистентно сохранены');

      // Повторная установка того же мода: защита от дублей. Второй jar того же
      // проекта ломает запуск, поэтому installMod отклоняет установку ещё до задачи.
      const eDup = catchError(() => m.installMod(inst.id, { source: 'modrinth', slug: 'lithium', title: 'Lithium' }));
      check(!!eDup && /уже установлен в сборке/.test(eDup.message), 'повторная установка: отклонена с понятной ошибкой (' + (eDup && eDup.message) + ')');
      eq(inst.userMods.length, 2, 'повторная установка: userMods не вырос');
      eq(m.listTasks().length, 3, 'повторная установка: задача не создавалась');
      eq(fs.readdirSync(modsDir).filter((n) => n.toLowerCase().startsWith('lithium')).length, 1, 'повторная установка: в mods один jar lithium');

      // Дубль с модом, который уже стоит в сборке как зависимость или корень,
      // тоже отклоняется (иначе рядом с ним появился бы второй jar).
      inst.depMods = [{ source: 'modrinth', projectId: 'AANobbMI', slug: 'sodium', title: 'Sodium', fileName: 'sodium-0.6.0.jar' }];
      const eDepDup = catchError(() => m.installMod(inst.id, { source: 'modrinth', slug: 'sodium', title: 'Sodium' }));
      check(!!eDepDup && /уже установлен в сборке/.test(eDepDup.message), 'дубль с зависимостью: отклонён');
      inst.depMods = [];
      inst.mods = [{ source: 'modrinth', projectId: 'AANobbMI', slug: 'sodium', title: 'Sodium', fileName: 'sodium-0.6.0.jar' }];
      const eRootDup = catchError(() => m.installMod(inst.id, { source: 'modrinth', slug: 'sodium', title: 'Sodium' }));
      check(!!eRootDup && /уже установлен в сборке/.test(eRootDup.message), 'дубль с корнем сборки: отклонён');
      inst.mods = [];

      m.dispose();
      check(m._disposed === true, 'dispose: менеджер помечен освобождённым');
    } finally {
      try { if (m) m.dispose(); } catch {}
      setEnv('NEAR_CLIENT_MODRINTH_API', prevMr);
      setEnv('NEAR_CLIENT_CURSEFORGE_API', prevCf);
      setEnv('CURSEFORGE_API_KEY', prevKey);
      await mock.close();
    }
  });
}
