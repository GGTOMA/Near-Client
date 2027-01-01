import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, Puzzle, Download, Check, FolderOpen, KeyRound, RefreshCw, ExternalLink, ShieldCheck,
  Server, X, ArrowRight, CircleAlert, Layers, Sparkles, SlidersHorizontal, Info
} from 'lucide-react';
import { useApp } from '../store.jsx';
import { LoaderBadge, SourceLogo, SourceBadge, Spinner, EmptyState, LoaderLogo } from '../components/ui.jsx';
import { SOURCE_COLORS, SOURCE_LABELS, LOADER_LABELS } from '../components/brand.jsx';
import { rgba, countLabel, errText } from '../utils.js';

const PAGE = 18;
const LOADER_OPTIONS = [
  { value: '', label: 'Любой загрузчик' },
  { value: 'fabric', label: 'Fabric' },
  { value: 'quilt', label: 'Quilt' },
  { value: 'forge', label: 'Forge' },
  { value: 'neoforge', label: 'NeoForge' }
];
const modKey = (m) => (m.source === 'curseforge' ? 'curseforge' : 'modrinth') + ':' + (m.slug || m.projectId || '');
const compact = (n) => {
  const v = Number(n) || 0;
  if (v >= 1e6) return (v / 1e6).toFixed(1).replace('.', ',') + ' млн';
  if (v >= 1e3) return Math.round(v / 1e3) + ' тыс.';
  return String(v);
};

function ModIcon({ mod, source }) {
  const [failed, setFailed] = useState(false);
  const color = SOURCE_COLORS[source] || SOURCE_COLORS.modrinth;
  if (mod.iconUrl && !failed) {
    return <div className="mod-icon"><img src={mod.iconUrl} alt="" loading="lazy" onError={() => setFailed(true)} /></div>;
  }
  const letter = String(mod.title || mod.slug || '?').trim().charAt(0).toUpperCase();
  return <div className="mod-icon mod-icon-fallback" style={{ color, background: rgba(color, 0.12), borderColor: rgba(color, 0.28) }}>{letter}</div>;
}

export default function Mods({ route }) {
  const { state, versions, searchMods, installMod, navigate, openModsFolder, openExternal, toast } = useApp();
  const params = route ? route.params : new URLSearchParams();
  const instances = (state && state.instances) || [];
  const mcOptions = useMemo(() => {
    const fromVersions = ((versions && versions.versions) || []).filter((v) => v.type === 'release').slice(0, 14).map((v) => v.id);
    return ['', ...Array.from(new Set(['26.4.1', '1.21.11', '1.21.4', '1.21.1', '1.20.1', ...fromVersions])).slice(0, 16)];
  }, [versions]);

  const initialTarget = (() => {
    const wanted = params.get('instance');
    return instances.find((i) => i.id === wanted)
      || instances.find((i) => i.installed && i.loader !== 'vanilla')
      || instances.find((i) => i.loader !== 'vanilla')
      || instances[0]
      || null;
  })();
  const initialSource = (params.get('source') === 'curseforge' || params.get('source') === 'cf') ? 'curseforge' : 'modrinth';
  const [targetId, setTargetId] = useState(initialTarget ? initialTarget.id : '');
  const [source, setSource] = useState(initialSource);
  const [query, setQuery] = useState(params.get('q') || '');
  const [mcVersion, setMcVersion] = useState(params.get('mc') || (initialTarget ? initialTarget.mcVersion : '1.21.11'));
  const [loader, setLoader] = useState(params.get('loader') != null ? params.get('loader') : ((initialTarget && initialTarget.loader !== 'vanilla') ? initialTarget.loader : ''));
  const [tick, setTick] = useState(0);
  const [hits, setHits] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [installingKey, setInstallingKey] = useState('');
  const [pending, setPending] = useState({});
  const seqRef = useRef(0);

  const target = instances.find((i) => i.id === targetId) || null;
  const cfConfigured = !!(state && state.integrations && state.integrations.curseforge && state.integrations.curseforge.configured)
    || !!(state && state.settings && String(state.settings.curseforgeApiKey || '').trim());
  const cfFromEnv = !!(state && state.integrations && state.integrations.curseforge && state.integrations.curseforge.keyFromEnv);

  // Поиск с задержкой; гонки запросов отсекаются по номеру поколения.
  useEffect(() => {
    if (source === 'curseforge' && !cfConfigured) {
      seqRef.current += 1;
      setHits([]); setTotal(0); setError(''); setLoading(false);
      return undefined;
    }
    const seq = ++seqRef.current;
    setLoading(true); setError('');
    const timer = setTimeout(async () => {
      try {
        const res = await searchMods({ source, query: query.trim(), mcVersion, loader, limit: PAGE, offset: 0 });
        if (seq !== seqRef.current) return;
        setHits(Array.isArray(res && res.hits) ? res.hits : []);
        setTotal(Number(res && res.total) || 0);
      } catch (e) {
        if (seq !== seqRef.current) return;
        setHits([]); setTotal(0); setError(errText(e));
      } finally {
        if (seq === seqRef.current) setLoading(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [source, query, mcVersion, loader, cfConfigured, tick, searchMods]);

  // Снимаем «Установка…» с мода, когда задача завершилась (успех/ошибка) или мод появился в сборке.
  useEffect(() => {
    setPending((prev) => {
      const keys = Object.keys(prev);
      if (!keys.length) return prev;
      const owned = new Set((((target && target.userMods) || [])).map(modKey));
      const tasks = (state && state.tasks) || [];
      const next = {};
      for (const k of keys) {
        const info = prev[k];
        const t = tasks.find((x) => x.id === info.taskId);
        const failed = t && (t.status === 'error' || t.status === 'cancelled');
        const done = owned.has(k) || (t && t.status === 'done');
        if (!done && !failed && Date.now() - info.at < 300000) next[k] = info;
      }
      return Object.keys(next).length === keys.length ? prev : next;
    });
  }, [state, target]);

  const ownedKeys = useMemo(() => new Set((((target && target.userMods) || [])).map(modKey)), [target]);
  // В составе сборки считаем и статические записи (корни + зависимости), и
  // автоматически докачанные зависимости — чтобы не ставить один мод дважды.
  const presetKeys = useMemo(() => new Set(
    (((target && target.mods) || []).concat((target && target.depMods) || []))
      .map((m) => (m.source === 'curseforge' ? 'curseforge' : 'modrinth') + ':' + m.slug)
  ), [target]);

  const pickTarget = (id) => {
    setTargetId(id);
    const inst = instances.find((i) => i.id === id);
    if (inst) {
      setMcVersion(inst.mcVersion);
      setLoader(inst.loader === 'vanilla' ? '' : inst.loader);
    }
  };

  const loadMore = async () => {
    if (loading || loadingMore) return;
    setLoadingMore(true);
    const seq = seqRef.current;
    try {
      const res = await searchMods({ source, query: query.trim(), mcVersion, loader, limit: PAGE, offset: hits.length });
      if (seq !== seqRef.current) return;
      const more = Array.isArray(res && res.hits) ? res.hits : [];
      setHits((prev) => {
        const seen = new Set(prev.map(modKey));
        return prev.concat(more.filter((m) => !seen.has(modKey(m))));
      });
      setTotal(Number(res && res.total) || total);
    } catch (e) {
      if (seq === seqRef.current) toast('error', 'Не удалось загрузить ещё моды: ' + errText(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const install = async (mod) => {
    if (!target) { toast('info', 'Сначала выберите сборку справа'); return; }
    if (installingKey) return;
    const key = modKey(mod);
    if (pending[key] || ownedKeys.has(key) || presetKeys.has(key)) return;
    if (!target.installed || target.installing) { toast('info', 'Сборка ещё не установлена — дождитесь окончания установки'); return; }
    if (target.loader === 'vanilla') { toast('info', 'Ванильная сборка не поддерживает моды — выберите сборку с загрузчиком'); return; }
    setInstallingKey(key);
    try {
      const res = await installMod(target.id, mod);
      if (res && res.task && res.task.id) setPending((prev) => ({ ...prev, [key]: { taskId: res.task.id, at: Date.now() } }));
    } finally {
      setInstallingKey('');
    }
  };

  const resetFilters = () => { setQuery(''); setMcVersion(''); setLoader(''); };
  const canInstall = !!target && target.installed && !target.installing && target.loader !== 'vanilla';
  const targetHint = !target ? 'Выберите сборку справа'
    : target.installing || !target.installed ? 'Сборка ещё устанавливается'
    : target.loader === 'vanilla' ? 'Ванильная сборка не принимает моды'
    : '';
  const userMods = (target && target.userMods) || [];
  const presetModCount = (((target && target.mods) || []).length);
  const autoDepCount = (((target && target.depMods) || []).length);

  return (
    <div className="page mods-page">
      <div className="page-head">
        <div>
          <div className="kicker"><Puzzle size={13} />Каталог модов · Modrinth + CurseForge</div>
          <h1 className="page-title">Моды</h1>
          <p className="page-sub">Найдите мод и установите его в готовую сборку в один клик. Modrinth работает без ключа, CurseForge — через официальный API с вашим ключом.</p>
        </div>
        <div className="page-actions mods-head-sources">
          <SourceBadge source="modrinth" />
          <SourceBadge source="curseforge" />
        </div>
      </div>

      <div className="mods-layout">
        <div className="mods-main">
          <div className="mods-toolbar">
            <div className="source-switch" role="tablist" aria-label="Источник модов">
              {['modrinth', 'curseforge'].map((s) => (
                <button key={s} type="button" role="tab" aria-selected={source === s}
                  className={'source-tab' + (source === s ? ' active' : '')}
                  style={source === s ? { '--src': SOURCE_COLORS[s], color: SOURCE_COLORS[s], borderColor: rgba(SOURCE_COLORS[s], 0.45), background: rgba(SOURCE_COLORS[s], 0.12) } : undefined}
                  onClick={() => setSource(s)}>
                  <SourceLogo source={s} size={17} /><span>{SOURCE_LABELS[s]}</span>
                </button>
              ))}
            </div>
            <div className="search mods-search">
              <Search size={15} />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Название мода: Sodium, Create, JEI…" aria-label="Поиск модов" />
              {query && <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Очистить поиск"><X size={13} /></button>}
            </div>
            <button type="button" className="icon-btn mods-refresh" onClick={() => setTick((t) => t + 1)} title="Обновить результаты" aria-label="Обновить результаты"><RefreshCw size={15} /></button>
          </div>

          <div className="mods-filters">
            <label className="mods-filter"><span>Версия Minecraft</span>
              <select value={mcVersion} onChange={(e) => setMcVersion(e.target.value)}>
                {mcOptions.map((v) => <option key={v || 'any'} value={v}>{v || 'Любая версия'}</option>)}
              </select>
            </label>
            <label className="mods-filter"><span>Загрузчик</span>
              <select value={loader} onChange={(e) => setLoader(e.target.value)}>
                {LOADER_OPTIONS.map((o) => <option key={o.value || 'any'} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            {(query || mcVersion || loader) ? <button type="button" className="btn btn-ghost btn-sm mods-reset" onClick={resetFilters}>Сбросить фильтры</button> : null}
          </div>

          <div className="mods-result-head">
            <span className="mods-count">
              {source === 'curseforge' && !cfConfigured ? 'CurseForge · требуется ключ'
                : loading ? 'Ищем моды…'
                : (total ? countLabel(total, 'мод', 'мода', 'модов') : 'Результаты') + (mcVersion ? ' · Minecraft ' + mcVersion : '') + (loader ? ' · ' + LOADER_LABELS[loader] : '')}
            </span>
            {loading && hits.length > 0 && <Spinner size={13} accent />}
          </div>

          {source === 'curseforge' && !cfConfigured ? (
            <div className="cf-gate">
              <div className="cf-gate-art">
                <SourceLogo source="curseforge" size={52} />
              </div>
              <div className="cf-gate-title">CurseForge требует API-ключ</div>
              <p className="cf-gate-text">CurseForge отдаёт каталог и файлы только по официальному ключу. Добавьте бесплатный ключ в настройках — и поиск, и установка модов CurseForge заработают здесь же. Готовые сборки с проверенными CurseForge-модами (например, JEI) устанавливаются и без ключа.</p>
              <div className="cf-gate-steps">
                <div className="cf-gate-step"><span className="cf-step-num">1</span><span>Откройте <button type="button" className="link-btn" onClick={() => openExternal('https://console.curseforge.com/')}>console.curseforge.com<ExternalLink size={11} /></button> и создайте API-ключ.</span></div>
                <div className="cf-gate-step"><span className="cf-step-num">2</span><span>Вставьте его в <button type="button" className="link-btn" onClick={() => navigate('/settings')}>Настройки → Доступ к CurseForge<ArrowRight size={11} /></button>.</span></div>
                <div className="cf-gate-step"><span className="cf-step-num">3</span><span>Вернитесь сюда — каталог CurseForge откроется автоматически.</span></div>
              </div>
              <div className="cf-gate-actions">
                <button type="button" className="btn btn-primary" onClick={() => navigate('/settings')}><KeyRound size={15} />Указать ключ в настройках</button>
                <button type="button" className="btn btn-ghost" onClick={() => openExternal('https://console.curseforge.com/')}>Получить ключ<ExternalLink size={13} /></button>
              </div>
            </div>
          ) : error ? (
            <div className="mods-error">
              <CircleAlert size={22} />
              <div className="mods-error-title">Не удалось получить список модов</div>
              <div className="mods-error-text">{error}</div>
              <button type="button" className="btn btn-sm" onClick={() => setTick((t) => t + 1)}><RefreshCw size={13} />Повторить</button>
            </div>
          ) : loading && !hits.length ? (
            <div className="mods-grid" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div className="mod-card mod-card-skeleton" key={i}>
                  <div className="skeleton skeleton-icon" />
                  <div className="skeleton skeleton-row" style={{ width: '62%' }} />
                  <div className="skeleton skeleton-row" style={{ width: '90%' }} />
                  <div className="skeleton skeleton-row" style={{ width: '74%' }} />
                </div>
              ))}
            </div>
          ) : !hits.length ? (
            <EmptyState icon={<Search size={24} />} title="Моды не найдены"
              text={'Попробуйте изменить запрос или выбрать другую версию Minecraft / загрузчик. Для CurseForge ищем в пределах выбранных фильтров.'}
              action={<button type="button" className="btn btn-sm" onClick={resetFilters}>Сбросить фильтры</button>} />
          ) : (
            <>
              <div className="mods-grid">
                {hits.map((mod) => {
                  const key = modKey(mod);
                  const src = mod.source === 'curseforge' ? 'curseforge' : 'modrinth';
                  const owned = ownedKeys.has(key);
                  const inPreset = presetKeys.has(key);
                  const isPending = !!pending[key] || installingKey === key;
                  const installed = owned || inPreset;
                  return (
                    <article className="mod-card" key={key}>
                      <div className="mod-card-top">
                        <ModIcon mod={mod} source={src} />
                        <div className="mod-card-title-wrap">
                          <h3 className="mod-title" title={mod.title}>{mod.title}</h3>
                          <div className="mod-author">{mod.author ? 'от ' + mod.author : 'автор не указан'}{mod.versionNumber ? ' · v' + mod.versionNumber : ''}</div>
                        </div>
                        <SourceBadge source={src} showLabel={false} size={14} />
                      </div>
                      <p className="mod-desc">{(mod.description || 'Описание недоступно.').slice(0, 170)}{(mod.description || '').length > 170 ? '…' : ''}</p>
                      <div className="mod-card-foot">
                        <span className="mod-downloads"><Download size={12} />{compact(mod.downloads)} загрузок</span>
                        {installed ? (
                          <span className="mod-owned" title={owned ? 'Установлен в выбранную сборку' : 'Уже входит в состав сборки'}><Check size={13} />{owned ? 'Установлен' : 'В сборке'}</span>
                        ) : (
                          <button type="button" className="btn btn-primary btn-sm mod-install-btn" onClick={() => install(mod)}
                            disabled={!canInstall || !!installingKey || isPending}
                            title={targetHint || ('Установить «' + mod.title + '» в «' + target.name + '»')}>
                            {isPending ? <><Spinner size={12} />Установка…</> : <><Download size={12} />Установить</>}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              {hits.length < total && (
                <div className="mods-more-row">
                  <button type="button" className="btn mods-more-btn" onClick={loadMore} disabled={loadingMore}>
                    {loadingMore ? <Spinner size={13} /> : <Sparkles size={13} />}
                    {loadingMore ? 'Загружаем…' : 'Показать ещё (' + (total - hits.length) + ')'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <aside className="mods-side">
          <section className="mods-side-card">
            <div className="mods-side-title"><Server size={15} />Куда установить</div>
            <label className="mods-target-label" htmlFor="mods-target">Сборка-получатель</label>
            <select id="mods-target" className="mods-target-select" value={targetId} onChange={(e) => pickTarget(e.target.value)}>
              {!instances.length && <option value="">Нет сборок</option>}
              {instances.map((i) => (
                <option key={i.id} value={i.id}>{i.name} · {i.presetId ? 'сборка' : (LOADER_LABELS[i.loader] || i.loader)}{i.installing ? ' · установка…' : (!i.installed ? ' · не установлена' : '')}</option>
              ))}
            </select>
            {target ? (
              <>
                <div className="mods-target-card">
                  <div className="mods-target-head">
                    <LoaderBadge loader={target.loader} version={target.loaderVersion} />
                    <span className="chip mono">{target.mcVersion}</span>
                  </div>
                  <div className="mods-target-name">{target.name}</div>
                  {target.presetTitle ? <div className="mods-target-preset"><Puzzle size={12} />Сборка «{target.presetTitle}» · {target.presetCategory}</div> : null}
                  <div className="mods-target-stats">
                    <span><strong>{presetModCount + userMods.length + autoDepCount}</strong> модов в сборке</span>
                    <span><strong>{userMods.length}</strong> добавлено вручную</span>
                    {autoDepCount > 0 && <span><strong>{autoDepCount}</strong> {autoDepCount === 1 ? 'зависимость' : 'зависимостей'} докачано</span>}
                  </div>
                </div>
                {target.loader === 'vanilla' ? (
                  <div className="mod-callout mod-callout-warn"><Info size={14} /><span>Ванильная сборка не принимает моды. Выберите сборку с Fabric, Quilt, Forge или NeoForge — или создайте её из готовой сборки.</span></div>
                ) : (!target.installed || target.installing) ? (
                  <div className="mod-callout"><Info size={14} /><span>Сборка ещё устанавливается. Моды можно будет добавлять после завершения — прогресс виден внизу справа.</span></div>
                ) : (
                  <div className="mods-target-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openModsFolder(target.id)}><FolderOpen size={13} />Папка mods</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/instances')}>К сборкам<ArrowRight size={13} /></button>
                  </div>
                )}
                {userMods.length > 0 && (
                  <div className="mods-owned-block">
                    <div className="mods-owned-title">Добавлены вами</div>
                    <div className="mods-owned-list">
                      {userMods.map((m) => (
                        <div className="mods-owned-row" key={modKey(m)}>
                          <SourceLogo source={m.source === 'curseforge' ? 'curseforge' : 'modrinth'} size={12} />
                          <span className="truncate">{m.title || m.slug}</span>
                          <Check size={12} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="mod-callout"><Info size={14} /><span>Сборок пока нет. Создайте сборку в разделе «Версии» или установите готовую.</span></div>
            )}
          </section>

          <section className="mods-side-card">
            <div className="mods-side-title"><ShieldCheck size={15} />Источники и доступ</div>
            <div className="src-row">
              <SourceLogo source="modrinth" size={22} />
              <div className="src-row-text"><div className="src-row-name">Modrinth</div><div className="src-row-sub">Открытый каталог · ключ не нужен</div></div>
              <span className="badge-soft ok">Доступен</span>
            </div>
            <div className="src-row">
              <SourceLogo source="curseforge" size={22} />
              <div className="src-row-text"><div className="src-row-name">CurseForge</div><div className="src-row-sub">{cfConfigured ? (cfFromEnv ? 'Ключ из переменной окружения' : 'Ключ добавлен в настройках') : 'Официальный API · нужен ключ'}</div></div>
              <span className={'badge-soft' + (cfConfigured ? ' ok' : ' warn')}>{cfConfigured ? 'Готов' : 'Нет ключа'}</span>
            </div>
            {!cfConfigured && (
              <div className="mods-key-cta">
                <div className="mods-key-hint"><KeyRound size={14} /><span>Бесплатный ключ выдаётся в консоли CurseForge и хранится локально в настройках лаунчера.</span></div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/settings')}><KeyRound size={13} />Добавить ключ</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => openExternal('https://console.curseforge.com/')}>console.curseforge.com<ExternalLink size={12} /></button>
              </div>
            )}
          </section>

          <section className="mods-side-card mods-side-howto">
            <div className="mods-side-title"><Layers size={15} />Как это работает</div>
            <ol className="howto-list">
              <li><span className="howto-num">1</span><span>Выберите сборку-получатель и фильтры версии/загрузчика.</span></li>
              <li><span className="howto-num">2</span><span>Найдите мод в каталоге Modrinth или CurseForge.</span></li>
              <li><span className="howto-num">3</span><span>Нажмите «Установить» — файл скачается в папку mods, проверится SHA-1 и появится в списке сборки.</span></li>
            </ol>
            <button type="button" className="btn btn-ghost btn-sm mods-howto-link" onClick={() => navigate('/packs')}>Не хватает сборки? Готовые наборы<ArrowRight size={13} /></button>
          </section>
        </aside>
      </div>
    </div>
  );
}
