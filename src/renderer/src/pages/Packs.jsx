import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Gauge, Palette, Compass, Server, Users, Ghost, Factory, Sparkles, Swords, ScrollText, Map as MapIcon,
  Crosshair, Armchair, HeartPulse, Workflow, Wheat, Baby, Coffee, Landmark, Star,
  Search, X, Download, Check, Package, Puzzle, Layers, ArrowRight, ShieldCheck, Boxes
} from 'lucide-react';
import { PRESETS, PRESET_CATEGORIES } from '@shared/presets.js';
import { useApp } from '../store.jsx';
import { LoaderBadge, SourceBadge, Spinner } from '../components/ui.jsx';
import { LOADER_LABELS } from '../components/brand.jsx';
import { countLabel, formatBytes, rgba, plural } from '../utils.js';

const ICONS = {
  Gauge, Palette, Compass, Server, Users, Ghost, Factory, Sparkles, Swords, ScrollText,
  Map: MapIcon, Crosshair, Armchair, HeartPulse, Workflow, Wheat, Baby, Coffee, Landmark, Star
};

function PresetIcon({ name, size = 26 }) {
  const Icon = ICONS[name] || Package;
  return <Icon size={size} strokeWidth={1.9} />;
}

function sourcesOf(preset) {
  const acc = {};
  for (const m of preset.mods) {
    const src = m.source === 'curseforge' ? 'curseforge' : 'modrinth';
    acc[src] = (acc[src] || 0) + 1;
  }
  return acc;
}

function PackModal({ preset, onClose, onInstall, installing }) {
  const sources = sourcesOf(preset);
  const totalBytes = preset.mods.reduce((sum, m) => sum + (Number(m.size) || 0), 0);
  const depCount = preset.mods.filter((m) => m.dep).length;
  const rootCount = preset.mods.length - depCount;
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !installing) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, installing]);
  return createPortal(
    <div className="overlay pack-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !installing) onClose(); }}>
      <div className="modal pack-modal" role="dialog" aria-modal="true" aria-label={'Сборка «' + preset.title + '»'} ref={ref}>
        <div className="pack-banner" style={{ '--accent': preset.accent, background: 'linear-gradient(115deg, ' + rgba(preset.accent, 0.32) + ' 0%, rgba(23,18,35,0.93) 58%, rgba(12,10,20,0.98) 100%)' }}>
          <div className="pack-banner-grid" />
          <div className="pack-banner-glow" style={{ background: 'radial-gradient(circle, ' + rgba(preset.accent, 0.4) + ', transparent 70%)' }} />
          <div className="pack-banner-icon" style={{ color: preset.accent, borderColor: rgba(preset.accent, 0.42), background: rgba(preset.accent, 0.14) }}>
            <PresetIcon name={preset.icon} size={34} />
          </div>
          <div className="pack-banner-text">
            <div className="pack-banner-top">
              <span className="pack-cat-chip" style={{ color: preset.accent, borderColor: rgba(preset.accent, 0.4), background: rgba(preset.accent, 0.12) }}>{preset.category}</span>
              <LoaderBadge loader={preset.loader} version={preset.loaderVersion} />
            </div>
            <h2 className="pack-banner-title">{preset.title}</h2>
            <p className="pack-banner-tag">{preset.tagline}</p>
          </div>
          <button type="button" className="icon-btn pack-banner-close" onClick={onClose} disabled={installing} aria-label="Закрыть"><X size={18} /></button>
        </div>

        <div className="pack-modal-body">
          <p className="pack-desc">{preset.description}</p>

          <div className="pack-meta-grid">
            <div className="pack-meta-tile"><span className="pack-meta-label">Minecraft</span><span className="pack-meta-value mono">{preset.mcVersion}</span></div>
            <div className="pack-meta-tile"><span className="pack-meta-label">Загрузчик</span><span className="pack-meta-value">{LOADER_LABELS[preset.loader] || preset.loader} <span className="mono muted">{preset.loaderVersion}</span></span></div>
            <div className="pack-meta-tile"><span className="pack-meta-label">Модов</span><span className="pack-meta-value">{preset.mods.length}{depCount > 0 && <span className="pack-meta-extra"> {rootCount} + {depCount} завис.</span>}</span></div>
            <div className="pack-meta-tile"><span className="pack-meta-label">Загрузка</span><span className="pack-meta-value">{totalBytes ? '≈ ' + formatBytes(totalBytes) : 'авто'}</span></div>
          </div>

          <div className="pack-sources-row">
            <span className="pack-sources-label">Источники</span>
            {Object.keys(sources).map((s) => (
              <span className="pack-source-item" key={s}><SourceBadge source={s} /><span className="pack-source-count">{countLabel(sources[s], 'мод', 'мода', 'модов')}</span></span>
            ))}
            {preset.mods.some((m) => m.mcVersion) ? <span className="pack-source-note">прямые ссылки CDN</span> : null}
          </div>

          <div className="pack-mods-head">
            <span className="pack-mods-title"><Puzzle size={14} />Состав сборки</span>
            <span className="pack-mods-sub">{countLabel(preset.mods.length, 'мод', 'мода', 'модов')}{depCount > 0 ? ' (включая ' + countLabel(depCount, 'зависимость', 'зависимости', 'зависимостей') + ')' : ''} · скачается автоматически при установке</span>
          </div>
          <div className="pack-mods-list">
            {preset.mods.map((m, i) => (
              <div className="pack-mod-row" key={m.slug + '-' + i}>
                <span className="pack-mod-num mono">{String(i + 1).padStart(2, '0')}</span>
                <span className="pack-mod-name">{m.name || m.title || m.slug}</span>
                {m.source === 'curseforge' && <SourceBadge source="curseforge" size={11} />}
                {m.dep && <span className="pack-mod-dep" title={'Обязательная зависимость для «' + (m.dependencyOf || 'мода сборки') + '»'}>зависимость</span>}
                <span className="pack-mod-slug mono">{m.slug}</span>
              </div>
            ))}
          </div>
          <div className="pack-note">
            <ShieldCheck size={14} />
            <span>Файлы загружаются с официальных CDN Modrinth и CurseForge и проверяются по SHA-1. Прогресс установки появится внизу справа.</span>
          </div>
        </div>

        <div className="pack-modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={installing}>Закрыть</button>
          <button type="button" className="btn btn-primary pack-install-main" onClick={() => onInstall(preset)} disabled={installing}>
            {installing ? <Spinner size={14} /> : <Download size={15} />}
            {installing ? 'Создаём сборку…' : 'Установить сборку'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function Packs({ route }) {
  const { state, createInstance, navigate } = useApp();
  const initialCat = route && route.params.get('cat');
  const [cat, setCat] = useState(initialCat && PRESET_CATEGORIES.includes(initialCat) ? initialCat : 'all');
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState(() => {
    const wanted = route && route.params.get('pack');
    return wanted && PRESETS.some((p) => p.id === wanted) ? wanted : null;
  });
  const [installingId, setInstallingId] = useState(null);

  const active = activeId ? PRESETS.find((p) => p.id === activeId) : null;

  const installedByPreset = useMemo(() => {
    const map = {};
    for (const inst of (state && state.instances) || []) {
      if (inst.presetId) map[inst.presetId] = inst;
    }
    return map;
  }, [state]);

  const categories = useMemo(() => {
    const counts = {};
    for (const p of PRESETS) counts[p.category] = (counts[p.category] || 0) + 1;
    return [{ id: 'all', label: 'Все', count: PRESETS.length }, ...PRESET_CATEGORIES.map((c) => ({ id: c, label: c, count: counts[c] || 0 }))];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PRESETS.filter((p) => (cat === 'all' || p.category === cat)
      && (!q || (p.title + ' ' + p.tagline + ' ' + p.description + ' ' + p.category + ' ' + p.mods.map((m) => (m.name || '') + ' ' + m.slug).join(' ')).toLowerCase().includes(q)));
  }, [cat, query]);

  const totalMods = useMemo(() => PRESETS.reduce((n, p) => n + p.mods.length, 0), []);

  const install = async (preset) => {
    if (installingId) return;
    setInstallingId(preset.id);
    try {
      const inst = await createInstance({ presetId: preset.id });
      if (inst) {
        setActiveId(null);
        navigate('/instances');
      }
    } finally {
      setInstallingId(null);
    }
  };

  return (
    <div className="page packs-page">
      <div className="page-head">
        <div>
          <div className="kicker"><Package size={13} />Каталог сборок</div>
          <h1 className="page-title">Готовые сборки</h1>
          <p className="page-sub">{PRESETS.length} собранных наборов под разные сценарии: оптимизация, приключения, серверы, техномагия и уют. Моды уже подобраны под версию и загрузчик, обязательные зависимости включены в состав — установка в один клик.</p>
        </div>
        <div className="page-actions packs-stats">
          <div className="stat-tile"><span className="stat-num">{PRESETS.length}</span><span className="stat-label">сборок</span></div>
          <div className="stat-tile"><span className="stat-num">{totalMods}</span><span className="stat-label">модов и зависимостей</span></div>
          <div className="stat-tile"><span className="stat-num">2</span><span className="stat-label">источника</span></div>
        </div>
      </div>

      <div className="packs-toolbar">
        <div className="search packs-search">
          <Search size={15} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск сборки или мода: Create, шейдеры, хоррор…" aria-label="Поиск по сборкам" />
          {query && <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Очистить поиск"><X size={13} /></button>}
        </div>
        <div className="pack-cats" role="tablist" aria-label="Категории сборок">
          {categories.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={cat === c.id}
              className={'pack-cat' + (cat === c.id ? ' active' : '')} onClick={() => setCat(c.id)}>
              {c.label}<span className="pack-cat-count">{c.count}</span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length ? (
        <div className="packs-grid">
          {filtered.map((p) => {
            const installed = installedByPreset[p.id];
            const sources = sourcesOf(p);
            const busy = installingId === p.id;
            return (
              <article key={p.id} className={'pack-card' + (installed ? ' is-installed' : '')} style={{ '--accent': p.accent }}>
                <div className="pack-art" style={{ background: 'linear-gradient(135deg, ' + rgba(p.accent, 0.36) + ' 0%, rgba(22,17,34,0.94) 62%, rgba(13,11,22,0.98) 100%)' }}>
                  <div className="pack-art-grid" />
                  <div className="pack-art-glow" style={{ background: 'radial-gradient(circle, ' + rgba(p.accent, 0.35) + ', transparent 68%)' }} />
                  <span className="pack-art-cat">{p.category}</span>
                  <div className="pack-art-icon" style={{ color: p.accent, borderColor: rgba(p.accent, 0.4), background: rgba(p.accent, 0.13) }}>
                    <PresetIcon name={p.icon} size={28} />
                  </div>
                  <div className="pack-art-foot">
                    <span className="pack-art-ver mono">{p.mcVersion}</span>
                    <span className="pack-art-loader" style={{ color: 'var(--text)' }}><LoaderBadge loader={p.loader} version={p.loaderVersion} size={13} /></span>
                  </div>
                  {installed && <span className="pack-installed-mark"><Check size={12} />В сборках</span>}
                </div>
                <div className="pack-body">
                  <h3 className="pack-title">{p.title}</h3>
                  <p className="pack-tagline">{p.tagline}</p>
                  <div className="pack-sources">
                    {Object.keys(sources).map((s) => (
                      <span className="pack-source-pill" key={s} title={(s === 'modrinth' ? 'Modrinth' : 'CurseForge') + ': ' + sources[s]}><SourceBadge source={s} size={12} showLabel={false} /><span>{sources[s]}</span></span>
                    ))}
                    <span className="pack-mods-count"><Puzzle size={12} />{countLabel(p.mods.length, 'мод', 'мода', 'модов')}</span>
                  </div>
                </div>
                <div className="pack-foot">
                  <button type="button" className="btn btn-ghost btn-sm pack-more" onClick={() => setActiveId(p.id)}>Подробнее<ArrowRight size={13} /></button>
                  <button type="button" className="btn btn-primary btn-sm pack-install" onClick={() => install(p)} disabled={!!installingId}>
                    {busy ? <Spinner size={13} /> : (installed ? <Boxes size={13} /> : <Download size={13} />)}
                    {busy ? 'Создаём…' : (installed ? 'Ещё раз' : 'Установить')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-card packs-empty">
          <div className="empty-icon"><Search size={24} /></div>
          <div className="empty-title">Ничего не найдено</div>
          <div className="empty-text">Попробуйте другой запрос или сбросьте фильтр категории.</div>
          <button type="button" className="btn btn-sm" onClick={() => { setQuery(''); setCat('all'); }}>Сбросить фильтр</button>
        </div>
      )}

      {active && <PackModal preset={active} installing={installingId === active.id} onClose={() => { if (!installingId) setActiveId(null); }} onInstall={install} />}
    </div>
  );
}
