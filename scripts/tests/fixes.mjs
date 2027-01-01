// Проверки исправлений запуска: обязательные зависимости модов, дубли,
// ignoreList для NeoForge/Forge, требования Java у модов, ранний выход игры.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import AdmZip from 'adm-zip';
import { resolveModDependencies, MODRINTH_DEP_ALIASES } from '../../src/main/core/moddeps.js';
import { installMods } from '../../src/main/core/modinstaller.js';
import { ensureIgnoreListHasJar } from '../../src/main/core/launch.js';
import { javaMajorForClassFile, scanJarJavaRequirement, classMajorToJavaMajor } from '../../src/main/core/java.js';
import { createPaths } from '../../src/main/core/paths.js';
import { earlyExitMessage, brokenGameMessage, EARLY_EXIT_WINDOW_MS, Manager } from '../../src/main/manager.js';
import {
  extraRequiredDepsFor, MOD_DEPS_REVISION, JAR_REQUIRED_DEPS,
  MODRINTH_OPTIONAL_DEPS, MOD_CONFLICTS, isOptionalMetadataDependency, findModConflicts
} from '../../src/shared/mod-deps.js';

const sha1 = (buf) => crypto.createHash('sha1').update(buf).digest('hex');

function makeReporter() {
  return {
    phases: [],
    progress: [],
    phase(label) { this.phases.push(label); },
    set(frac) { this.progress.push(frac); }
  };
}

// Небольшой макет Modrinth API с графом зависимостей.
function createFixMock() {
  const requests = [];
  let origin = '';
  const projects = new Map();
  const versions = new Map();
  const files = new Map();

  const addProject = (id, slug, title) => {
    const p = { id, slug, title, icon_url: origin + '/icon.png' };
    projects.set(id, p);
    projects.set(slug, p);
  };
  const addVersion = (projectId, v) => {
    if (!versions.has(projectId)) versions.set(projectId, []);
    versions.get(projectId).push(v);
  };
  const addFile = (name, buf) => files.set(name, buf);
  const mkVer = (id, projectId, num, filename, deps, loaders, mc) => ({
    id,
    project_id: projectId,
    name: num,
    version_number: num,
    version_type: 'release',
    date_published: '2026-01-01T00:00:00Z',
    game_versions: mc || ['1.20.1'],
    loaders: loaders || ['fabric'],
    files: [{ primary: true, filename, url: origin + '/files/' + filename, size: (files.get(filename) || Buffer.alloc(10)).length, hashes: { sha1: sha1(files.get(filename) || Buffer.alloc(10)) } }],
    dependencies: deps || []
  });

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, origin || 'http://127.0.0.1');
    requests.push({ path: u.pathname, method: req.method });
    const send = (code, body, type) => {
      const buf = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
      res.writeHead(code, { 'content-type': type || 'application/json; charset=utf-8', 'content-length': buf.length });
      res.end(buf);
    };
    try {
      let m = u.pathname.match(/^\/mr\/project\/([^/]+)\/version$/);
      if (m) {
        const p = projects.get(decodeURIComponent(m[1]));
        return p ? send(200, versions.get(p.id) || []) : send(404, { error: 'not_found' });
      }
      m = u.pathname.match(/^\/mr\/project\/([^/]+)$/);
      if (m) {
        const p = projects.get(decodeURIComponent(m[1]));
        return p ? send(200, p) : send(404, { error: 'not_found' });
      }
      m = u.pathname.match(/^\/mr\/version\/([^/]+)$/);
      if (m) {
        for (const list of versions.values()) {
          const v = list.find((x) => x.id === decodeURIComponent(m[1]));
          if (v) return send(200, v);
        }
        return send(404, { error: 'not_found' });
      }
      if (u.pathname.startsWith('/files/')) {
        const name = decodeURIComponent(u.pathname.slice('/files/'.length));
        const buf = files.get(name);
        return buf ? send(200, buf, 'application/octet-stream') : send(404, { error: 'not_found' });
      }
      return send(404, { error: 'not_found' });
    } catch (e) {
      return send(500, { error: String((e && e.message) || e) });
    }
  });

  return {
    requests,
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
    },
    addFile,
    addVersion,
    mkVer,
    addProject,
    get origin() { return origin; }
  };
}

export async function runFixTests({ group, check, eq, rootDir }) {
  const prevMr = process.env.NEAR_CLIENT_MODRINTH_API;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'near-client-fixes-'));
  const mock = createFixMock();
  try {
    fs.mkdirSync(path.join(tmp, 'mods'), { recursive: true });
    await group('Запуск: зависимости модов, ignoreList, Java и ранний выход', async () => {
      const base = await mock.listen();
      process.env.NEAR_CLIENT_MODRINTH_API = base + '/mr';

      // --- данные макета ---
      mock.addFile('lodestone-1.8.2.jar', Buffer.from('lodestone jar data '.repeat(20)));
      mock.addProject('bN3xUWdo', 'lodestonelib', 'Lodestone');
      mock.addVersion('bN3xUWdo', mock.mkVer('CohX6yP1', 'bN3xUWdo', '1.8.2', 'lodestone-1.8.2.jar', [], ['fabric'], ['1.20.1']));
      mock.addFile('rootinstall-1.0.jar', Buffer.from('rootinstall jar data '.repeat(20)));
      mock.addFile('depb-1.0.jar', Buffer.from('depb jar data '.repeat(20)));
      mock.addFile('depf-1.0.jar', Buffer.from('depf jar data '.repeat(20)));
      mock.addProject('ROOT', 'rootmod', 'Корневой мод');
      mock.addProject('ROOTB', 'rootb', 'Второй корень');
      mock.addProject('ROOTINSTALL', 'rootinstall', 'Устанавливаемый корень');
      mock.addProject('DEPB', 'depb', 'Dep B');
      mock.addProject('DEPF', 'depf', 'Dep F');
      mock.addProject('DEPC', 'depc', 'Dep C');
      mock.addProject('TKB6INcv', 'aliasdep', 'Alias Dep');
      mock.addProject('NOMATCH', 'nomatch', 'NoMatch');
      mock.addVersion('DEPB', mock.mkVer('v-b', 'DEPB', '1.0.0', 'depb-1.0.jar', [{ dependency_type: 'required', project_id: 'DEPF' }]));
      mock.addVersion('DEPF', mock.mkVer('v-f', 'DEPF', '1.0.0', 'depf-1.0.jar', [{ dependency_type: 'required', project_id: 'DEPB' }]));
      mock.addVersion('DEPC', mock.mkVer('v-c', 'DEPC', '1.0.1', 'depc-old.jar', []));
      mock.addVersion('DEPC', mock.mkVer('v-c2', 'DEPC', '2.0.0', 'depc-new.jar', []));
      mock.addVersion('TKB6INcv', mock.mkVer('v-alias', 'TKB6INcv', '1.0.0', 'aliasdep-1.0.jar', []));
      mock.addVersion('NOMATCH', mock.mkVer('v-nm', 'NOMATCH', '1.0.0', 'nomatch-1.0.jar', [], ['forge'], ['1.20.1']));
      mock.addVersion('ROOTINSTALL', mock.mkVer('v-install', 'ROOTINSTALL', '1.0.0', 'rootinstall-1.0.jar', [{ dependency_type: 'required', project_id: 'DEPB' }]));
      // Sable/C2ME OpenCL/ScalableLux — для проверок конфликта и необязательной зависимости.
      mock.addFile('sable.jar', Buffer.from('sable jar data '.repeat(20)));
      mock.addFile('c2me-ocl.jar', Buffer.from('c2me ocl jar '.repeat(20)));
      mock.addFile('scalablelux.jar', Buffer.from('scalablelux jar '.repeat(20)));
      mock.addProject('T9PomCSv', 'sable', 'Sable');
      mock.addProject('qtPMklut', 'c2me-ocl', 'C2ME OpenCL');
      mock.addProject('Ps1zyz6x', 'scalablelux', 'ScalableLux');
      mock.addVersion('T9PomCSv', mock.mkVer('v-sable', 'T9PomCSv', '2.0.7', 'sable.jar', [], ['neoforge'], ['1.21.1']));
      mock.addVersion('Ps1zyz6x', mock.mkVer('v-sl', 'Ps1zyz6x', '0.1.0.1', 'scalablelux.jar', [], ['neoforge'], ['1.21.1']));
      mock.addVersion('qtPMklut', mock.mkVer('v-ocl', 'qtPMklut', '0.4.0', 'c2me-ocl.jar', [{ dependency_type: 'required', project_id: 'Ps1zyz6x' }], ['neoforge'], ['1.21.1']));

      const norm = (d) => ({ projectId: d.project_id || '', versionId: d.version_id || '', type: d.dependency_type || '' });
      const rootDeps = [
        { dependency_type: 'required', project_id: 'DEPB' },
        { dependency_type: 'required', project_id: 'DEPC', version_id: 'v-c' },
        { dependency_type: 'optional', project_id: 'OPT' },
        { dependency_type: 'required', project_id: 'cC0JkO8i' },
        { dependency_type: 'required', project_id: 'NOPROJ' },
        { dependency_type: 'required', project_id: 'NOMATCH' }
      ];
      const root = { source: 'modrinth', projectId: 'ROOT', slug: 'rootmod', title: 'Корневой мод', dependencies: rootDeps.map(norm) };

      // 1. Закрытие зависимостей: транзитивность, цикл, версия, алиас, ошибки.
      const before = mock.requests.length;
      const out = await resolveModDependencies([root], { mcVersion: '1.20.1', loader: 'fabric' });
      eq(out.dependencies.map((d) => d.projectId).sort().join(','), 'DEPB,DEPC,DEPF,TKB6INcv', 'зависимости: все обязательные, без optional');
      const byId = new Map(out.dependencies.map((d) => [d.projectId, d]));
      eq(byId.get('DEPB').dependencyOf, 'Корневой мод', 'зависимость DEPB привязана к корню');
      eq(byId.get('DEPF').dependencyOf, 'Dep B', 'транзитивная DEPF привязана к Dep B');
      eq(byId.get('DEPC').versionId, 'v-c', 'закреплённая версия DEPC выбрана');
      eq(byId.get('DEPC').fileName, 'depc-old.jar', 'закреплённая версия DEPC: верный файл');
      eq(byId.get('TKB6INcv').resolvedFromAlias, 'cC0JkO8i', 'алиас cC0JkO8i разрешён в TKB6INcv');
      check(!!MODRINTH_DEP_ALIASES.cC0JkO8i, 'алиас объявлен в MODRINTH_DEP_ALIASES');
      eq(out.warnings.length, 1, 'отсутствующий проект: одно предупреждение');
      check(/NOPROJ/.test(out.warnings[0].message) && /не найдена/.test(out.warnings[0].message), 'предупреждение про NOPROJ');
      eq(out.failed.length, 1, 'несовместимая зависимость: одна ошибка');
      check(/Не удалось получить зависимость «NoMatch»/.test(out.failed[0].error), 'ошибка про NoMatch с названием');
      check(/нужна для «Корневой мод»/.test(out.failed[0].error), 'ошибка называет родителя');
      check(out.scanned >= 5, 'обработано достаточно зависимостей: ' + out.scanned);
      const reqs = mock.requests.slice(before).map((r) => r.path);
      check(!reqs.some((p) => /\/project\/OPT(\/|$)/.test(p)), 'optional-зависимость не запрашивалась');
      check(!reqs.some((p) => /\/project\/cC0JkO8i(\/|$)/.test(p)), 'битый project_id не запрашивался напрямую');
      eq(reqs.filter((p) => p === '/mr/project/DEPF/version').length, 1, 'транзитивная зависимость запрошена один раз');
      eq(reqs.filter((p) => p === '/mr/project/DEPB/version').length, 1, 'цикл не приводит к повторному запросу');

      // 2. existingMods: уже установленные моды не планируются и не запрашиваются.
      const rootB = {
        source: 'modrinth', projectId: 'ROOTB', slug: 'rootb', title: 'Второй корень',
        dependencies: [
          norm({ dependency_type: 'required', project_id: 'DEPB' }),
          norm({ dependency_type: 'required', project_id: 'DEPC' })
        ]
      };
      const before2 = mock.requests.length;
      const out2 = await resolveModDependencies([rootB], {
        mcVersion: '1.20.1', loader: 'fabric',
        existingMods: [
          { source: 'modrinth', projectId: 'DEPB', slug: 'depb' },
          { source: 'modrinth', slug: 'depc', title: 'Dep C' }
        ]
      });
      eq(out2.dependencies.length, 0, 'existingMods: уже установленные зависимости не добавляются');
      eq(out2.failed.length + out2.warnings.length, 0, 'existingMods: нет ошибок и предупреждений');
      const reqs2 = mock.requests.slice(before2).map((r) => r.path);
      check(!reqs2.some((p) => /DEPB|DEPC/.test(p)), 'existingMods: API для установленных зависимостей не дёргается (' + reqs2.join(',') + ')');

      // 3. installMods + existingMods: не скачивает уже стоящую зависимость.
      const paths = createPaths(path.join(tmp, 'fix-install'));
      const ctx = { paths };
      const reqEntry = { source: 'modrinth', slug: 'rootinstall', title: 'Устанавливаемый корень' };
      const instA = { id: 'fix-fabric-a', mcVersion: '1.20.1', loader: 'fabric' };
      const resA = await installMods(ctx, instA, makeReporter(), undefined, [0, 100], [reqEntry], {
        existingMods: [{ source: 'modrinth', projectId: 'DEPB', slug: 'depb', fileName: 'depb-1.0.jar' }]
      });
      eq(resA.installedCount, 1, 'installMods(existingMods): установлен только корень');
      eq(resA.dependenciesCount, 0, 'installMods(existingMods): новых зависимостей нет');
      eq(resA.failed.length, 0, 'installMods(existingMods): без ошибок');
      check(fs.existsSync(path.join(resA.modsDir, 'rootinstall-1.0.jar')), 'installMods(existingMods): корень скачан');
      check(!fs.existsSync(path.join(resA.modsDir, 'depb-1.0.jar')), 'installMods(existingMods): зависимость повторно не скачана');
      const instB = { id: 'fix-fabric-b', mcVersion: '1.20.1', loader: 'fabric' };
      const resB = await installMods(ctx, instB, makeReporter(), undefined, [0, 100], [reqEntry], {});
      eq(resB.installedCount, 3, 'installMods без existingMods: корень и две зависимости установлены');
      eq(resB.dependenciesCount, 2, 'installMods без existingMods: две новые зависимости (DEPB → DEPF)');
      check(fs.existsSync(path.join(resB.modsDir, 'depb-1.0.jar')), 'installMods без existingMods: DEPB скачана');
      check(fs.existsSync(path.join(resB.modsDir, 'depf-1.0.jar')), 'installMods без existingMods: транзитивная DEPF скачана');
      eq(resB.installed.map((x) => x.dependencyOf || '').filter(Boolean).length, 2, 'обе зависимости помечены dependencyOf');
      eq(resB.failed.length, 0, 'installMods без existingMods: без ошибок');


      // 3b. Статические зависимости из jar: malum → lodestone (в метаданных Modrinth пусто).
      eq(JAR_REQUIRED_DEPS.length, 1, 'реестр jar-зависимостей: одно проверенное правило');
      eq(extraRequiredDepsFor({ slug: 'malum' })[0].projectId, 'bN3xUWdo', 'malum → Lodestone (projectId)');
      eq(extraRequiredDepsFor({ slug: 'malum' })[0].slug, 'lodestonelib', 'malum → lodestone (slug)');
      eq(extraRequiredDepsFor({ slug: 'malum' })[0].versionId, 'CohX6yP1', 'malum → Lodestone 1.8.2 (pinned)');
      eq(extraRequiredDepsFor({ projectId: 'jgzwYsAN' }).length, 1, 'правило срабатывает и по projectId');
      eq(extraRequiredDepsFor({ slug: 'create' }).length, 0, 'для обычных модов jar-правил нет');
      check(/^\d{4}-\d{2}-\d{2}\.\d+$/.test(MOD_DEPS_REVISION), 'ревизия правил зависимостей задана: ' + MOD_DEPS_REVISION);
      const malumRoot = { source: 'modrinth', projectId: 'MALUM', slug: 'malum', title: 'Malum', dependencies: [] };
      const beforeStatic = mock.requests.length;
      const outStatic = await resolveModDependencies([malumRoot], { mcVersion: '1.20.1', loader: 'fabric' });
      eq(outStatic.dependencies.map((d) => d.projectId).join(','), 'bN3xUWdo', 'статика: Lodestone скачан как зависимость Malum');
      eq(outStatic.dependencies[0].slug, 'lodestonelib', 'статика: slug Lodestone');
      eq(outStatic.dependencies[0].fileName, 'lodestone-1.8.2.jar', 'статика: закреплённый файл Lodestone 1.8.2');
      eq(outStatic.dependencies[0].dependencyOf, 'Malum', 'статика: зависимость привязана к Malum');
      eq(outStatic.failed.length + outStatic.warnings.length, 0, 'статика: без ошибок и предупреждений');
      const staticReqs = mock.requests.slice(beforeStatic).map((x) => x.path);
      eq(staticReqs.filter((p) => p === '/mr/project/bN3xUWdo/version').length, 1, 'статика: Lodestone запрошен один раз');
      const outStatic2 = await resolveModDependencies([malumRoot], {
        mcVersion: '1.20.1', loader: 'fabric',
        existingMods: [{ source: 'modrinth', projectId: 'bN3xUWdo', slug: 'lodestonelib' }]
      });
      eq(outStatic2.dependencies.length, 0, 'статика: уже установленный Lodestone не дублируется');
      const outStatic3 = await resolveModDependencies([malumRoot, { source: 'modrinth', projectId: 'bN3xUWdo', slug: 'lodestonelib', title: 'Lodestone', dependencies: [] }], { mcVersion: '1.20.1', loader: 'fabric' });
      eq(outStatic3.dependencies.length, 0, 'статика: Lodestone-корень не скачивается вторым jar');
      const beforeStatic4 = mock.requests.length;
      await resolveModDependencies([{ source: 'modrinth', projectId: 'ROOTB', slug: 'rootb', title: 'Второй корень', dependencies: [] }], { mcVersion: '1.20.1', loader: 'fabric' });
      check(!mock.requests.slice(beforeStatic4).some((x) => /bN3xUWdo|lodestone/.test(x.path)), 'статика: для мода без правила Lodestone не запрашивается');

      // 3b-2. Modrinth required → jar optional и конфликт с Sable: c2me-ocl → scalablelux.
      eq(MODRINTH_OPTIONAL_DEPS.length, 1, 'необязательные зависимости: одно правило');
      eq(MOD_CONFLICTS.length, 1, 'конфликты модов: одно правило');
      check(isOptionalMetadataDependency({ slug: 'c2me-ocl' }, { projectId: 'Ps1zyz6x' }), 'c2me-ocl → ScalableLux пропускается (projectId)');
      check(isOptionalMetadataDependency({ projectId: 'qtPMklut' }, { project_id: 'Ps1zyz6x' }), 'c2me-ocl → ScalableLux пропускается (snake_case project_id)');
      check(!isOptionalMetadataDependency({ slug: 'create' }, { projectId: 'Ps1zyz6x' }), 'для других модов ScalableLux не пропускается');
      check(!isOptionalMetadataDependency({ slug: 'c2me-ocl' }, { projectId: 'DEPB' }), 'для c2me-ocl другие зависимости не пропускаются');
      const conf = findModConflicts([{ slug: 'create' }, { slug: 'sable', projectId: 'T9PomCSv' }, { slug: 'scalablelux', projectId: 'Ps1zyz6x' }]);
      eq(conf.length, 1, 'конфликт Sable ↔ ScalableLux найден');
      eq(conf[0].target.slug, 'scalablelux', 'конфликт: отключаем ScalableLux');
      eq(conf[0].keeper.slug, 'sable', 'конфликт: Sable остаётся');
      check(/Sable/.test(conf[0].reason), 'конфликт: причина указана');
      eq(findModConflicts([{ slug: 'scalablelux', projectId: 'Ps1zyz6x' }]).length, 0, 'без Sable ScalableLux не отключается');
      const oclRoot = { source: 'modrinth', projectId: 'qtPMklut', slug: 'c2me-ocl', title: 'C2ME OpenCL', dependencies: [{ dependency_type: 'required', project_id: 'Ps1zyz6x' }].map(norm) };
      const beforeOcl = mock.requests.length;
      const outOcl = await resolveModDependencies([oclRoot], { mcVersion: '1.21.1', loader: 'neoforge' });
      eq(outOcl.dependencies.length, 0, 'c2me-ocl: ScalableLux не скачивается как зависимость');
      eq(outOcl.failed.length + outOcl.warnings.length, 0, 'c2me-ocl: без ошибок и предупреждений');
      check(!mock.requests.slice(beforeOcl).some((x) => /Ps1zyz6x|scalablelux/i.test(x.path)), 'c2me-ocl: запроса ScalableLux нет совсем');

      // 3c. Синхронизация уже созданных сборок: новые моды каталога и ревизия правил.
      const syncPaths = createPaths(path.join(tmp, 'sync-fix'));
      const syncMgr = {
        paths: syncPaths,
        _persistInstances() {},
        _mergePresetMods: Manager.prototype._mergePresetMods,
        _disableConflictingMods: Manager.prototype._disableConflictingMods,
        _syncModsBeforeLaunch: Manager.prototype._syncModsBeforeLaunch
      };
      const mkSyncInst = (id, extra) => Object.assign({
        id, presetId: null, mcVersion: '1.20.1', loader: 'fabric',
        mods: [{ source: 'modrinth', slug: 'create', projectId: 'LNytGWDc', fileName: 'create.jar' }],
        depMods: [], userMods: [], modsSynced: true, userModsSynced: true,
        modDepsRevision: MOD_DEPS_REVISION
      }, extra || {});
      const syncModsDir = path.join(syncPaths.instanceDir('sync-fast'), 'mods');
      fs.mkdirSync(syncModsDir, { recursive: true });
      fs.writeFileSync(path.join(syncModsDir, 'create.jar'), 'jar');
      const syncFast = mkSyncInst('sync-fast');
      eq(await syncMgr._syncModsBeforeLaunch(syncFast, null, null), null, 'синхронизация: при актуальной ревизии и всех файлах сеть не нужна');
      const syncOldRev = mkSyncInst('sync-oldrev', { modDepsRevision: null });
      const oldRevDir = path.join(syncPaths.instanceDir('sync-oldrev'), 'mods');
      fs.mkdirSync(oldRevDir, { recursive: true });
      fs.writeFileSync(path.join(oldRevDir, 'create.jar'), 'jar');
      eq(await syncMgr._syncModsBeforeLaunch(syncOldRev, null, null), null, 'синхронизация: старая ревизия без затронутых модов не гоняет сеть');
      eq(syncOldRev.modDepsRevision, MOD_DEPS_REVISION, 'синхронизация: ревизия обновлена без перекачки');
      const syncNewPreset = {
        id: 'sync-newpreset', presetId: 'tech-works', mcVersion: '1.21.1', loader: 'neoforge',
        mods: [{ source: 'modrinth', slug: 'create', projectId: 'LNytGWDc', fileName: 'create.jar' }],
        depMods: [{ source: 'modrinth', slug: 'sable', projectId: 'T9PomCSv', fileName: 'sable.jar' }],
        userMods: [], modsSynced: true, userModsSynced: true, modDepsRevision: null
      };
      const merged = syncMgr._mergePresetMods(syncNewPreset);
      eq(merged, true, 'новые моды каталога: Tech-сборка дополняется при синхронизации');
      check(syncNewPreset.mods.some((m) => m.slug === 'create-aeronautics'), 'новые моды каталога: Create Aeronautics добавлен в существующую Tech-сборку');
      check(syncNewPreset.mods.some((m) => m.slug === 'mekanism'), 'новые моды каталога: Mekanism добавлен в существующую Tech-сборку');
      check(syncNewPreset.mods.some((m) => m.slug === 'sable' && m.fileName === 'sable.jar'), 'новые моды каталога: Sable перенесён из зависимостей в корни с файлом');
      eq(syncNewPreset.mods.filter((m) => m.slug === 'sable').length, 1, 'новые моды каталога: Sable не задублирован');
      check(!syncNewPreset.depMods.some((m) => m.slug === 'sable'), 'новые моды каталога: Sable убран из depMods после переноса');
      eq(syncMgr._mergePresetMods(syncNewPreset), false, 'новые моды каталога: повторная синхронизация идемпотентна');
      const oldFactory = {
        id: 'old-factory', presetId: 'factory-floor', mcVersion: '1.20.1', loader: 'forge',
        mods: [{ source: 'modrinth', slug: 'create', fileName: 'create-1.20.1.jar' }],
        depMods: [], userMods: []
      };
      eq(syncMgr._mergePresetMods(oldFactory), false, 'старая Forge-сборка не смешивается с модами 1.21.1');
      eq(oldFactory.mods.length, 1, 'старая Forge-сборка: состав модов не изменён');
      const normOld = Manager.prototype.normalizeInstance.call({ defaultInstanceName: Manager.prototype.defaultInstanceName }, { id: 'old-factory', mcVersion: '1.20.1', loader: 'forge', presetId: 'factory-floor' });
      eq(normOld.presetOutdated, true, 'старая Forge-сборка помечена устаревшей');
      const normNew = Manager.prototype.normalizeInstance.call({ defaultInstanceName: Manager.prototype.defaultInstanceName }, { id: 'new-factory', mcVersion: '1.21.1', loader: 'neoforge', presetId: 'factory-floor', modDepsRevision: MOD_DEPS_REVISION });
      eq(normNew.presetOutdated, false, 'актуальная NeoForge-сборка не помечена устаревшей');
      eq(normNew.modDepsRevision, MOD_DEPS_REVISION, 'normalizeInstance сохраняет ревизию правил');
      eq(normNew.disabledMods.length, 0, 'normalizeInstance: пустой список отключённых модов');

      // 3d. Конфликт Sable ↔ ScalableLux: отключаем ScalableLux, не ломая C2ME OpenCL.
      const conflictPaths = createPaths(path.join(tmp, 'conflict-fix'));
      const conflictMgr = {
        paths: conflictPaths,
        ctx: { paths: conflictPaths },
        _persistInstances() {},
        emitStateSoon() {},
        emitToast(level, message) { this.toasts.push({ level, message }); },
        toasts: [],
        getCurseforgeKey() { return ''; },
        _mergePresetMods: Manager.prototype._mergePresetMods,
        _disableConflictingMods: Manager.prototype._disableConflictingMods,
        _syncModsBeforeLaunch: Manager.prototype._syncModsBeforeLaunch
      };
      const cModsDir = path.join(conflictPaths.instanceDir('conflict-tech'), 'mods');
      const cDisabledDir = path.join(conflictPaths.instanceDir('conflict-tech'), 'mods-disabled');
      fs.mkdirSync(cModsDir, { recursive: true });
      fs.writeFileSync(path.join(cModsDir, 'sable.jar'), 'sable jar data '.repeat(20));
      fs.writeFileSync(path.join(cModsDir, 'c2me-ocl.jar'), 'c2me ocl jar '.repeat(20));
      fs.writeFileSync(path.join(cModsDir, 'scalablelux.jar'), 'scalablelux jar '.repeat(20));
      const cInst = mkSyncInst('conflict-tech', {
        mods: [{ source: 'modrinth', slug: 'sable', projectId: 'T9PomCSv', title: 'Sable', fileName: 'sable.jar' }],
        depMods: [{ source: 'modrinth', slug: 'scalablelux', projectId: 'Ps1zyz6x', title: 'ScalableLux', fileName: 'scalablelux.jar', dependencyOf: 'C2ME OpenCL' }],
        userMods: [{ source: 'modrinth', slug: 'c2me-ocl', projectId: 'qtPMklut', title: 'C2ME OpenCL', fileName: 'c2me-ocl.jar' }],
        mcVersion: '1.21.1', loader: 'neoforge', modDepsRevision: '2026-12-29.1'
      });
      const beforeConflict = mock.requests.length;
      const cRes = await conflictMgr._syncModsBeforeLaunch(cInst, null, null);
      check(!!cRes && typeof cRes === 'object', 'конфликт: синхронизация не вышла раньше времени');
      eq(cInst.depMods.length, 0, 'конфликт: ScalableLux убран из depMods');
      check(!fs.existsSync(path.join(cModsDir, 'scalablelux.jar')), 'конфликт: ScalableLux.jar убран из mods');
      check(fs.existsSync(path.join(cDisabledDir, 'scalablelux.jar')), 'конфликт: ScalableLux.jar сохранён в mods-disabled');
      check(fs.existsSync(path.join(cModsDir, 'sable.jar')), 'конфликт: Sable остался в mods');
      check(cInst.userMods.some((m) => m.slug === 'c2me-ocl'), 'конфликт: пользовательский C2ME OpenCL не тронут');
      eq(cInst.disabledMods.length, 1, 'конфликт: запись об отключении сохранена');
      eq(cInst.disabledMods[0].slug, 'scalablelux', 'конфликт: в disabledMods именно ScalableLux');
      check(/Sable/.test(cInst.disabledMods[0].reason || ''), 'конфликт: причина в disabledMods');
      check(conflictMgr.toasts.some((t) => t.level === 'warn' && /ScalableLux/.test(t.message) && /Sable/.test(t.message)), 'конфликт: показано предупреждение пользователю');
      eq(cInst.modDepsRevision, MOD_DEPS_REVISION, 'конфликт: ревизия правил обновлена после синхронизации');
      eq(cRes && cRes.installedCount, 2, 'конфликт: Sable и C2ME OpenCL установлены, ScalableLux не ставился');
      const conflictReqs = mock.requests.slice(beforeConflict).map((x) => x.path);
      check(!conflictReqs.some((p) => /Ps1zyz6x|scalablelux/i.test(p)), 'конфликт: ScalableLux не запрашивался и не переустановлен');
      eq(conflictMgr._disableConflictingMods(cInst), 0, 'конфликт: повторное отключение идемпотентно');
      eq(cInst.disabledMods.length, 1, 'конфликт: запись не задублирована');
      // Без Sable ScalableLux не трогаем.
      const cKeepDir = path.join(conflictPaths.instanceDir('conflict-keep'), 'mods');
      fs.mkdirSync(cKeepDir, { recursive: true });
      fs.writeFileSync(path.join(cKeepDir, 'scalablelux.jar'), 'scalablelux jar '.repeat(20));
      const cKeep = mkSyncInst('conflict-keep', { mods: [{ source: 'modrinth', slug: 'scalablelux', projectId: 'Ps1zyz6x', fileName: 'scalablelux.jar' }] });
      eq(conflictMgr._disableConflictingMods(cKeep), 0, 'без Sable ScalableLux не отключается');
      check(fs.existsSync(path.join(cKeepDir, 'scalablelux.jar')), 'без Sable файл ScalableLux на месте');

      // 4. ignoreList: клиентский jar обязан попадать в список игнорируемых NeoForge/Forge.
      eq(ensureIgnoreListHasJar('-DignoreList=foo.jar,neoforge-21.1.268.jar', 'C:/x/1.21.1.jar'), '-DignoreList=foo.jar,neoforge-21.1.268.jar,1.21.1.jar', 'ignoreList: клиентский jar добавлен');
      eq(ensureIgnoreListHasJar('-DignoreList=foo.jar,1.21.1.jar', 'C:/x/1.21.1.jar'), '-DignoreList=foo.jar,1.21.1.jar', 'ignoreList: без дубля');
      eq(ensureIgnoreListHasJar('-DignoreList=', '/x/client-1.21.1.jar'), '-DignoreList=client-1.21.1.jar', 'ignoreList: пустой список');
      eq(ensureIgnoreListHasJar('-Dfoo=bar', '1.21.1.jar'), '-Dfoo=bar', 'ignoreList: чужие аргументы не трогаем');
      eq(ensureIgnoreListHasJar(null, '1.21.1.jar'), '', 'ignoreList: null');
      eq(ensureIgnoreListHasJar('-DignoreList=a.jar', ''), '-DignoreList=a.jar', 'ignoreList: без jar не меняем');

      // 5. Сканирование Java-требований модов (class file major 69 → Java 25).
      const classBuf = (major) => { const b = Buffer.alloc(8); b.writeUInt32BE(0xcafebabe, 0); b.writeUInt16BE(0, 4); b.writeUInt16BE(major, 6); return b; };
      const jar25 = path.join(tmp, 'mod25.jar');
      const z25 = new AdmZip();
      z25.addFile('com/example/Mod.class', classBuf(69));
      z25.addFile('com/example/Helper.class', classBuf(61));
      z25.addFile('META-INF/versions/21/com/example/Mod.class', classBuf(65));
      z25.writeZip(jar25);
      const scan25 = scanJarJavaRequirement(jar25);
      eq(scan25.classMajor, 69, 'скан jar: class major 69');
      eq(scan25.javaMajor, 25, 'скан jar: Java 25');
      const jarVersioned = path.join(tmp, 'versioned.jar');
      const zv = new AdmZip();
      zv.addFile('META-INF/versions/21/com/example/Only.class', classBuf(65));
      zv.writeZip(jarVersioned);
      eq(scanJarJavaRequirement(jarVersioned).classMajor, 0, 'скан jar: META-INF/versions игнорируется');
      eq(javaMajorForClassFile(Buffer.from('not-a-class')), 0, 'javaMajorForClassFile: не class → 0');
      eq(classMajorToJavaMajor(69), 25, 'classMajorToJavaMajor(69)');
      eq(classMajorToJavaMajor(52), 8, 'classMajorToJavaMajor(52)');
      eq(EARLY_EXIT_WINDOW_MS, 3200, 'окно раннего выхода — 3200 мс');

      // 6. Сообщение о раннем выходе игры.
      const m1 = earlyExitMessage(['[main/ERROR] java.lang.UnsupportedClassVersionError: class file version 69.0', 'at foo.Bar(Bar.java:1)'], 1);
      check(/Игра завершилась сразу после запуска/.test(m1), 'ранний выход: шапка сообщения');
      check(/UnsupportedClassVersionError/.test(m1), 'ранний выход: причина из лога');
      check(/Java/.test(m1), 'ранний выход: подсказка про Java');
      const m2 = earlyExitMessage(['[main/ERROR] Missing or unsupported mandatory dependencies: mod x requires y'], 1);
      check(/зависимостей модов/.test(m2), 'ранний выход: подсказка про зависимости');
      const m3 = earlyExitMessage(['[main/INFO] Starting minecraft server'], 0);
      check(/код 0/.test(m3) && /Starting minecraft server/.test(m3), 'ранний выход: код и последняя строка');

      // 6b. Зависание NeoForge при конфликте модов (broken mod state).
      const brokenLogs = [
        '[29дек.2026 19:44:41.123] [main/ERROR]: Incompatibilities between mods:',
        "Mod 'sable' is incompatible with 'scalablelux', versions: ' '; Version found: '0.1.0.1+neoforge.1cb1e91'",
        '[29дек.2026 19:45:09.161] [Render thread/FATAL] [net.neoforged.fml.ModLoader/CORE]: Error during pre-loading phase: Mod sable is incompatible with scalablelux any'
      ];
      const bm = brokenGameMessage(brokenLogs);
      check(/sable/.test(bm) && /scalablelux/.test(bm), 'зависание: имена конфликтующих модов в сообщении');
      check(/Запуск остановлен/.test(bm), 'зависание: сообщение говорит об остановке запуска');
      check(/несовместим/.test(bm), 'зависание: человеческая формулировка конфликта');
      eq(brokenGameMessage(['[main/INFO] Setting user', '[main/INFO] Sound engine started']), '', 'обычный лог не считается зависанием');
      eq(brokenGameMessage(Array(4).fill('[main/ERROR] Cowardly refusing to send event x to a broken mod state')), '', '1–4 Cowardly-строк ещё не повод убивать игру');
      check(/сломанное состояние/.test(brokenGameMessage(Array(5).fill('[main/ERROR] Cowardly refusing to send event x to a broken mod state'))), '5+ Cowardly-строк → зависание');
      const preOnly = brokenGameMessage(['[Render thread/FATAL] [net.neoforged.fml.ModLoader/CORE]: Error during pre-loading phase: Missing or unsupported mandatory dependencies']);
      check(/Missing or unsupported mandatory dependencies/.test(preOnly), 'pre-loading ошибка попадает в сообщение');
      eq(brokenGameMessage([]), '', 'пустой лог не считается зависанием');

      console.log('  [проверки исправлений: mock-запросов ' + mock.requests.length + ']');
    });
  } finally {
    if (prevMr === undefined) delete process.env.NEAR_CLIENT_MODRINTH_API;
    else process.env.NEAR_CLIENT_MODRINTH_API = prevMr;
    await mock.close();
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}
