import React, { useEffect, useMemo, useState } from 'react';
import {
  Search, Download, CheckCircle2, Clock, Layers, RefreshCw, PackageOpen, Info, Sparkles
} from 'lucide-react';
import { useApp } from '../store.jsx';
import { Pill, Spinner, Progress } from '../components/ui.jsx';
import { LOADER_ORDER, loaderMeta, versionTypeMeta, formatDate, countLabel, rgba, taskPercent } from '../utils.js';

const TABS = [
  { key: 'all', label: 'Все' },
  { key: 'release', label: 'Релизы' },
  { key: 'snapshot', label: 'Снапшоты' },
  { key: 'old', label: 'Старые' }
];
const loaderCache = new Map();
const matchTab = (v, tab) => tab === 'all' || (tab === 'old' ? (v.type === 'old_beta' || v.type === 'old_alpha') : v.type === tab);

export default function Versions({ route }) {
  const { versions, state, loadLoaders, createInstance, toast } = useApp();
  const routeV = route && route.params ? route.params.get('v') : null;
  const routeLoader = route && route.params ? route.params.get('loader') : null;
  const list = (versions && versions.versions) || [];
  const [selected, setSelected] = useState(routeV || null);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [activeLoader, setActiveLoader] = useState(LOADER_ORDER.includes(routeLoader) ? routeLoader : 'fabric');
  const [loaderVersion, setLoaderVersion] = useState(null);
  const [loaderSearch, setLoaderSearch] = useState('');
  const [loaders, setLoaders] = useState(null);
  const [loadingLoaders, setLoadingLoaders] = useState(false);
  const [loadersFailed, setLoadersFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [name, setName] = useState('');
  const [nameDirty, setNameDirty] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!list.length) return;
    if (routeV && list.some((v) => v.id === routeV)) { setSelected(routeV); return; }
    setSelected((prev) => (prev && list.some((v) => v.id === prev) ? prev : ((versions.latest && versions.latest.release) || list[0].id)));
  }, [versions, routeV]);

  const selectedObj = useMemo(() => list.find((v) => v.id === selected) || null, [list, selected]);
  const counts = useMemo(() => {
    const c = { all: list.length, release: 0, snapshot: 0, old: 0 };
    for (const v of list) {
      if (v.type === 'release') c.release++;
      else if (v.type === 'snapshot') c.snapshot++;
      else c.old++;
    }
    return c;
  }, [list]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((v) => matchTab(v, tab) && (!q || v.id.toLowerCase().includes(q)));
  }, [list, tab, search]);
  const installedVanilla = useMemo(() => new Set(((state && state.instances) || []).filter((i) => i.loader === 'vanilla' && i.installed && !i.installing).map((i) => i.mcVersion)), [state && state.instances]);

  useEffect(() => {
    if (activeLoader === 'vanilla' || !selected) { setLoaders(null); setLoadingLoaders(false); setLoadersFailed(false); return; }
    let cancelled = false;
    setLoaderSearch('');
    const cached = loaderCache.get(selected);
    if (cached) { setLoaders(cached); setLoadingLoaders(false); setLoadersFailed(false); return; }
    setLoadingLoaders(true); setLoaders(null); setLoadersFailed(false);
    loadLoaders(selected).then((res) => {
      if (cancelled) return;
      if (res) { loaderCache.set(selected, res); setLoaders(res); } else { setLoadersFailed(true); }
      setLoadingLoaders(false);
    });
    return () => { cancelled = true; };
  }, [selected, activeLoader, reloadKey, loadLoaders]);

  const currentList = activeLoader !== 'vanilla' && loaders ? (loaders[activeLoader] || []) : [];
  useEffect(() => {
    if (activeLoader === 'vanilla') { setLoaderVersion(null); return; }
    setLoaderVersion((prev) => {
      if (prev && currentList.some((l) => l.id === prev)) return prev;
      const best = currentList.find((l) => l.recommended) || currentList[0] || null;
      return best ? best.id : null;
    });
  }, [currentList, activeLoader]);

  const defaultName = useMemo(() => {
    if (!selected) return '';
    if (activeLoader === 'vanilla') return 'Minecraft ' + selected;
    return loaderMeta(activeLoader).label + (loaderVersion ? ' ' + loaderVersion : '') + ' · ' + selected;
  }, [selected, activeLoader, loaderVersion]);
  useEffect(() => { if (!nameDirty) setName(defaultName); }, [defaultName, nameDirty]);

  const pickVersion = (id) => {
    setSelected(id);
    setLoaderVersion(null);
    setLoaderSearch('');
    setNameDirty(false);
  };
  const pickLoader = (key) => {
    setActiveLoader(key);
    setLoaderVersion(null);
    setLoaderSearch('');
    setNameDirty(false);
  };
  const create = async () => {
    if (!selected || creating) return;
    if (activeLoader !== 'vanilla' && !loaderVersion) { toast('info', 'Выберите версию загрузчика'); return; }
    setCreating(true);
    const inst = await createInstance({ name: name.trim() || undefined, mcVersion: selected, loader: activeLoader, loaderVersion: activeLoader === 'vanilla' ? null : loaderVersion });
    setCreating(false);
    if (inst) setNameDirty(false);
  };

  const loaderList = currentList.filter((l) => !loaderSearch.trim() || l.label.toLowerCase().includes(loaderSearch.trim().toLowerCase()));
  const activeTask = ((state && state.tasks) || []).filter((t) => t.status === 'running' && t.kind === 'install' && t.subtitle && selectedObj && t.subtitle.includes(selectedObj.id)).sort((a, b) => b.startedAt - a.startedAt)[0] || null;
  const canCreate = !!selected && !creating && (activeLoader === 'vanilla' || (!!loaderVersion && !loadingLoaders && !loadersFailed));
  const tmSel = selectedObj ? versionTypeMeta(selectedObj.type) : null;
  const latest = (versions && versions.latest) || (state && state.latest) || {};
  const currentTask = activeTask;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Версии Minecraft</h1>
          <p className="page-sub">Выберите версию Minecraft, загрузчик и создайте сборку — файлы загрузятся автоматически.</p>
        </div>
        <div className="page-actions">
          {latest.release && (
            <button type="button" className="quick-chip" onClick={() => { pickVersion(latest.release); setTab('all'); setSearch(''); }} title="Выбрать последний релиз">
              <Sparkles size={13} />Последний релиз: <span className="mono">{latest.release}</span>
            </button>
          )}
        </div>
      </div>

      <div className="versions-layout">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div className="versions-toolbar">
            <div className="search">
              <Search size={15} />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Поиск версии, например 1.20.1 или 26.4" aria-label="Поиск версии Minecraft" />
            </div>
            <div className="segmented" role="tablist" aria-label="Тип версии">
              {TABS.map((t) => (
                <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={'seg-btn' + (tab === t.key ? ' active' : '')} onClick={() => setTab(t.key)}>
                  {t.label}<span className="seg-count">{counts[t.key]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="version-list" role="listbox" aria-label="Список версий Minecraft">
            <div className="version-list-head">
              <span>Найдено: {countLabel(filtered.length, 'версия', 'версии', 'версий')}{tab !== 'all' || search.trim() ? ' · фильтр активен' : ''}</span>
              <span>{tab === 'old' ? 'Старые беты и альфы' : 'Сначала новые'}</span>
            </div>
            {filtered.length ? filtered.map((v) => {
              const vt = versionTypeMeta(v.type);
              const isSel = v.id === selected;
              const installed = installedVanilla.has(v.id);
              return (
                <div key={v.id} role="option" aria-selected={isSel} tabIndex={0}
                  className={'version-row' + (isSel ? ' selected' : '')}
                  onClick={() => pickVersion(v.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickVersion(v.id); } }}>
                  <span className="version-id">{v.id}</span>
                  <Pill color={vt.color}>{vt.label}</Pill>
                  <span className="version-date">{formatDate(v.releaseTime)}</span>
                  <span className="version-right">
                    {installed && <span className="installed-mark"><CheckCircle2 size={13} />Установлена</span>}
                    <button type="button" className="row-loader-btn" onClick={(e) => { e.stopPropagation(); pickVersion(v.id); pickLoader('fabric'); }}
                      title={'Загрузчики для ' + v.id} aria-label={'Загрузчики для ' + v.id}>
                      <Layers size={12} />Загрузчики
                    </button>
                  </span>
                </div>
              );
            }) : (
              <div className="version-empty">
                <Search size={26} style={{ color: 'var(--dim)' }} />
                <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>Ничего не найдено</div>
                <div style={{ fontSize: 12 }}>Попробуйте изменить запрос или сбросить фильтр.</div>
                <button type="button" className="btn btn-sm" onClick={() => { setSearch(''); setTab('all'); }}>Сбросить фильтр</button>
              </div>
            )}
          </div>
        </div>

        <aside className="version-panel" aria-label="Параметры новой сборки">
          {selectedObj ? (
            <>
              <div className="vp-head">
                <div className="vp-title-row">
                  <span className="vp-title">{selectedObj.id}</span>
                  <Pill color={tmSel.color}>{tmSel.label}</Pill>
                </div>
                <div className="vp-meta">
                  <Clock size={12} /><span>{formatDate(selectedObj.releaseTime)}</span>
                  {installedVanilla.has(selectedObj.id) && <><span className="dot-sep" /><span className="installed-mark"><CheckCircle2 size={12} />Vanilla установлена</span></>}
                </div>
              </div>
              <div className="vp-divider" />

              <div className="field">
                <span className="field-label">Загрузчик</span>
                <div className="loader-tabs" role="tablist" aria-label="Загрузчик">
                  {LOADER_ORDER.map((key) => {
                    const lm = loaderMeta(key);
                    const active = activeLoader === key;
                    return (
                      <button key={key} type="button" role="tab" aria-selected={active} className={'loader-tab' + (active ? ' active' : '')} onClick={() => pickLoader(key)}>
                        <span className="dot" style={{ background: lm.color }} />{lm.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeLoader === 'vanilla' ? (
                <>
                  <div className="vp-desc">Чистая ванильная сборка Minecraft {selectedObj.id}. Без модов и загрузчиков — то, что нужно для классической игры.</div>
                  <div className="vp-features">
                    <div className="vp-feature"><CheckCircle2 size={14} />Автоматическая загрузка Java и ассетов</div>
                    <div className="vp-feature"><CheckCircle2 size={14} />Совместимость с любыми мирами и серверами</div>
                    <div className="vp-feature"><CheckCircle2 size={14} />Быстрый запуск без лишних настроек</div>
                  </div>
                </>
              ) : loadingLoaders ? (
                <div aria-label="Загрузка списка загрузчиков">
                  {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton skeleton-row" style={{ opacity: 1 - i * 0.15 }} />)}
                  <div className="vp-hint" style={{ marginTop: 8 }}><Spinner size={13} accent /><span>Ищем подходящие версии {loaderMeta(activeLoader).label} для {selectedObj.id}…</span></div>
                </div>
              ) : loadersFailed ? (
                <div className="loader-state">
                  <div className="loader-state-icon"><RefreshCw size={18} /></div>
                  <div className="loader-state-title">Не удалось загрузить загрузчики</div>
                  <div className="loader-state-text">Проверьте соединение и попробуйте ещё раз.</div>
                  <button type="button" className="btn btn-sm" onClick={() => { loaderCache.delete(selected); setReloadKey((k) => k + 1); }}><RefreshCw size={13} />Повторить</button>
                </div>
              ) : currentList.length === 0 ? (
                <div className="loader-state">
                  <div className="loader-state-icon"><PackageOpen size={18} /></div>
                  <div className="loader-state-title">{loaderMeta(activeLoader).label} не поддерживает {selectedObj.id}</div>
                  <div className="loader-state-text">Для этой версии Minecraft пока нет сборок {loaderMeta(activeLoader).label}. Выберите другой загрузчик или версию игры — например, Fabric или Forge.</div>
                  <button type="button" className="btn btn-sm" onClick={() => { pickLoader('fabric'); }}><Layers size={13} />Выбрать Fabric</button>
                </div>
              ) : (
                <>
                  {currentList.length > 8 && (
                    <div className="search loader-search">
                      <Search size={14} />
                      <input type="search" value={loaderSearch} onChange={(e) => setLoaderSearch(e.target.value)} placeholder={'Поиск версии ' + loaderMeta(activeLoader).label} aria-label="Поиск версии загрузчика" />
                    </div>
                  )}
                  <div className="loader-list" role="listbox" aria-label={'Версии ' + loaderMeta(activeLoader).label}>
                    {loaderList.length ? loaderList.map((l) => {
                      const sel = l.id === loaderVersion;
                      return (
                        <button key={l.id} type="button" role="option" aria-selected={sel} className={'loader-row' + (sel ? ' selected' : '')} onClick={() => setLoaderVersion(l.id)}>
                          <span className="radio" />
                          <span className="loader-label">{l.label}</span>
                          <span className="loader-badges">
                            {l.recommended && <span className="badge-mini" style={{ color: '#6ee7b7', background: 'rgba(52,211,153,.12)', borderColor: 'rgba(52,211,153,.28)' }}>Рекомендуемая</span>}
                            {l.type === 'beta' && <span className="badge-mini" style={{ color: '#fcd34d', background: 'rgba(251,191,36,.1)', borderColor: 'rgba(251,191,36,.25)' }}>Бета</span>}
                            {l.type === 'stable' && !l.recommended && <span className="badge-mini" style={{ color: '#93c5fd', background: 'rgba(96,165,250,.1)', borderColor: 'rgba(96,165,250,.25)' }}>Стабильная</span>}
                          </span>
                        </button>
                      );
                    }) : (
                      <div className="loader-state" style={{ minHeight: 110 }}>
                        <div className="loader-state-text">Версии загрузчика по запросу не найдены.</div>
                        <button type="button" className="btn btn-sm" onClick={() => setLoaderSearch('')}>Сбросить поиск</button>
                      </div>
                    )}
                  </div>
                  <div className="vp-desc" style={{ fontSize: 11.5 }}>
                    {loaderMeta(activeLoader).label} {loaderVersion || ''} для Minecraft {selectedObj.id}. Рекомендуемая версия выбрана автоматически — её можно изменить.
                  </div>
                </>
              )}

              <div className="vp-divider" />
              <div className="vp-create">
                <div className="field">
                  <label className="field-label" htmlFor="new-instance-name">Название сборки</label>
                  <input id="new-instance-name" type="text" value={name} maxLength={48} placeholder="Например, Моя сборка"
                    onChange={(e) => { setName(e.target.value); setNameDirty(true); }} />
                </div>
                {currentTask && (
                  <div>
                    <div className="inst-install-row" style={{ marginBottom: 5 }}>
                      <span className="truncate">{currentTask.title}</span>
                      <span className="pct">{taskPercent(currentTask) != null ? taskPercent(currentTask) + '%' : ''}</span>
                    </div>
                    <Progress value={taskPercent(currentTask)} />
                  </div>
                )}
                <button type="button" className="btn btn-primary" onClick={create} disabled={!canCreate}>
                  {creating ? <Spinner size={15} /> : <Download size={16} />}
                  {creating ? 'Создаём сборку…' : 'Создать сборку'}
                </button>
                <div className="vp-hint">
                  <Info size={13} />
                  <span>{activeLoader === 'vanilla' ? 'Сборка появится в разделе «Сборки».' : 'Понадобятся Java и файлы ' + loaderMeta(activeLoader).label + ' — они загрузятся автоматически.'} Прогресс установки — внизу справа.</span>
                </div>
              </div>
            </>
          ) : (
            <div className="loader-state" style={{ border: 'none', background: 'transparent' }}>
              <div className="loader-state-icon"><Layers size={18} /></div>
              <div className="loader-state-title">Выберите версию слева</div>
              <div className="loader-state-text">После выбора здесь появятся загрузчики и настройки новой сборки.</div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
