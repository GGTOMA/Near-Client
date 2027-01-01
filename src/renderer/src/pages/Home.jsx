import React, { useMemo, useState } from 'react';
import {
  ArrowRight, Download, Play, Layers, Package, Puzzle, Sparkles, Check, CircleAlert, UserPlus,
  Boxes, ChevronRight, Gauge, Compass, Factory, Coffee, Server, Clock, ShieldCheck, FolderOpen, RefreshCw
} from 'lucide-react';
import { PRESETS, getPreset } from '@shared/presets.js';
import { useApp } from '../store.jsx';
import { Avatar, BrandMark, LoaderBadge, Spinner } from '../components/ui.jsx';
import { LoaderLogo, SourceLogo, LOADER_LABELS, SOURCE_LABELS } from '../components/brand.jsx';

const LOADER_ORDER = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'];
import { buildHash, formatRelative, rgba, taskPercent } from '../utils.js';

const FEATURED_IDS = ['fps-boost', 'adventure-call', 'tech-works', 'cozy-evening'];
const FEATURED_ICONS = { 'fps-boost': Gauge, 'adventure-call': Compass, 'tech-works': Factory, 'cozy-evening': Coffee };

const STEPS = [
  { n: '01', icon: Layers, title: 'Версия и загрузчик', text: 'Любая версия Minecraft — от 26.4.1 до старых альф, плюс Fabric, Quilt, Forge и NeoForge.', to: '/versions', cta: 'К версиям' },
  { n: '02', icon: Package, title: 'Готовая сборка или моды', text: '20 готовых наборов модов или отдельные моды с Modrinth и CurseForge.', to: '/packs', cta: 'К сборкам' },
  { n: '03', icon: Play, title: 'Аккаунт и запуск', text: 'Офлайн-аккаунт, автоскачивание Java и запуск кнопкой «Играть» из карточки сборки.', to: '/instances', cta: 'Мои сборки' }
];

function statusOf(inst, state) {
  if (state.running && state.running.instanceId === inst.id) return { tone: 'running', label: 'Запущена' };
  if (inst.installing) {
    const task = ((state.tasks || []).filter((t) => t.instanceId === inst.id && t.status === 'running').pop());
    const pct = taskPercent(task);
    return { tone: 'installing', label: pct == null ? 'Установка…' : 'Установка ' + pct + '%' };
  }
  if (inst.installed) return { tone: 'ok', label: 'Готова' };
  return { tone: 'idle', label: 'Не установлена' };
}

export default function Home() {
  const { state, navigate, createInstance, launchInstance, openAccounts, launchingId } = useApp();
  const [installingId, setInstallingId] = useState(null);
  const instances = (state && state.instances) || [];
  const accounts = (state && state.accounts) || [];
  const selectedAccount = accounts.find((a) => a.id === (state && state.selectedAccountId)) || null;
  const running = state && state.running;

  const featured = useMemo(() => FEATURED_IDS.map((id) => getPreset(id)).filter(Boolean), []);
  const recent = useMemo(() => instances.slice().sort((a, b) => ((b.lastPlayed || b.createdAt || 0) - (a.lastPlayed || a.createdAt || 0))).slice(0, 3), [instances]);

  const installPreset = async (preset) => {
    if (installingId) return;
    setInstallingId(preset.id);
    try {
      const inst = await createInstance({ presetId: preset.id });
      if (inst) navigate('/instances');
    } finally { setInstallingId(null); }
  };

  const openPack = (preset) => navigate('/packs?pack=' + preset.id);

  return (
    <div className="page home-page">
      <section className="hero">
        <div className="hero-content">
          <div className="hero-kicker"><span className="kicker-dot" />Near Client · лаунчер Minecraft</div>
          <h1 className="hero-title">Minecraft<br /><span className="hero-title-accent">версии и сборки.</span></h1>
          <p className="hero-sub">Загружает и запускает Minecraft: все версии из каталога Mojang, Vanilla, Fabric, Quilt, Forge и NeoForge, офлайн-аккаунты, моды с Modrinth и CurseForge и 20 готовых сборок.</p>
          <div className="hero-actions">
            <a className="btn btn-primary btn-lg" href={buildHash('/versions')} onClick={(e) => { e.preventDefault(); navigate('/versions'); }}><Download size={17} />Выбрать версию</a>
            <a className="btn btn-lg hero-btn-ghost" href={buildHash('/packs')} onClick={(e) => { e.preventDefault(); navigate('/packs'); }}><Package size={16} />20 готовых сборок</a>
          </div>
          <div className="hero-loaders">
            <span className="hero-loaders-label">Загрузчики</span>
            {LOADER_ORDER.map((l) => (
              <span className="hero-loader" key={l}><LoaderLogo loader={l} size={15} />{LOADER_LABELS[l]}</span>
            ))}
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-art-grid" />
          <div className="hero-art-ring ring-1" />
          <div className="hero-art-ring ring-2" />
          <div className="hero-art-glow" />
          <div className="hero-art-mark"><BrandMark size={198} tile={false} title="" /></div>
          <div className="hero-chip hero-chip-a">
            <span className="hero-chip-icon"><Gauge size={16} /></span>
            <span className="hero-chip-text"><strong>Турбо FPS</strong><small>13 модов · Fabric</small></span>
          </div>
          <div className="hero-chip hero-chip-b">
            <span className="hero-chip-src"><SourceLogo source="modrinth" size={17} /><SourceLogo source="curseforge" size={17} /></span>
            <span className="hero-chip-text"><strong>2 каталога модов</strong><small>Modrinth + CurseForge</small></span>
          </div>
          <div className="hero-chip hero-chip-c">
            <span className="hero-chip-icon"><Package size={16} /></span>
            <span className="hero-chip-text"><strong>20 сборок</strong><small>моды под версию и загрузчик</small></span>
          </div>
          <div className="hero-art-version mono">Near Client · v1.0.0</div>
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <div>
            <div className="kicker"><Package size={13} />Готовые сборки</div>
            <h2 className="section-title">20 наборов модов под версию и загрузчик</h2>
          </div>
          <a className="section-link" href={buildHash('/packs')} onClick={(e) => { e.preventDefault(); navigate('/packs'); }}>Все {PRESETS.length} сборок<ArrowRight size={14} /></a>
        </div>
        <div className="home-packs">
          {featured.map((p) => {
            const Icon = FEATURED_ICONS[p.id] || Package;
            const busy = installingId === p.id;
            return (
              <article className="home-pack" key={p.id} style={{ '--accent': p.accent }}>
                <button type="button" className="home-pack-art" onClick={() => openPack(p)}
                  style={{ background: 'linear-gradient(135deg, ' + rgba(p.accent, 0.34) + ' 0%, rgba(22,17,34,0.94) 64%, rgba(13,11,22,0.98) 100%)' }}
                  aria-label={'Подробнее о сборке «' + p.title + '»'}>
                  <span className="home-pack-art-grid" />
                  <span className="home-pack-icon" style={{ color: p.accent, borderColor: rgba(p.accent, 0.4), background: rgba(p.accent, 0.13) }}><Icon size={25} /></span>
                  <span className="home-pack-cat">{p.category}</span>
                  <span className="home-pack-ver mono">{p.mcVersion}</span>
                </button>
                <div className="home-pack-body">
                  <button type="button" className="home-pack-title" onClick={() => openPack(p)}>{p.title}</button>
                  <p className="home-pack-tag">{p.tagline}</p>
                  <div className="home-pack-meta">
                    <LoaderBadge loader={p.loader} version={p.loaderVersion} size={12} />
                    <span className="home-pack-mods"><Puzzle size={12} />{p.mods.length} модов</span>
                  </div>
                </div>
                <div className="home-pack-foot">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => openPack(p)}>Состав<ArrowRight size={12} /></button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => installPreset(p)} disabled={!!installingId}>
                    {busy ? <Spinner size={12} /> : <Download size={12} />}{busy ? 'Создаём…' : 'Установить'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <div className="home-grid">
        <div className="home-col">
          <section className="home-panel">
            <div className="home-panel-head">
              <div>
                <div className="kicker"><Sparkles size={13} />Быстрый старт</div>
                <h2 className="home-panel-title">От установки до игры — три шага</h2>
              </div>
            </div>
            <div className="steps">
              {STEPS.map(({ n, icon: Icon, title, text, to, cta }) => (
                <a className="step-row" key={n} href={buildHash(to)} onClick={(e) => { e.preventDefault(); navigate(to); }}>
                  <span className="step-num mono">{n}</span>
                  <span className="step-icon"><Icon size={17} /></span>
                  <span className="step-text"><strong>{title}</strong><small>{text}</small></span>
                  <span className="step-link">{cta}<ArrowRight size={13} /></span>
                </a>
              ))}
            </div>
          </section>

          <section className="home-panel">
            <div className="home-panel-head">
              <div>
                <div className="kicker"><Boxes size={13} />Мои сборки</div>
                <h2 className="home-panel-title">Недавние сборки</h2>
              </div>
              <a className="section-link" href={buildHash('/instances')} onClick={(e) => { e.preventDefault(); navigate('/instances'); }}>Все сборки<ArrowRight size={14} /></a>
            </div>
            {recent.length ? (
              <div className="home-recent">
                {recent.map((inst) => {
                  const st = statusOf(inst, state || {});
                  const modsTotal = (inst.modsInstalled != null ? inst.modsInstalled : (inst.mods || []).length) + ((inst.userMods || []).length) + ((inst.depMods || []).length);
                  const isRunning = running && running.instanceId === inst.id;
                  const busyLaunch = launchingId === inst.id;
                  return (
                    <div className="home-recent-row" key={inst.id}>
                      <button type="button" className="home-recent-main" onClick={() => navigate('/instances')}>
                        <LoaderBadge loader={inst.loader} size={13} showLabel={false} />
                        <span className="home-recent-text">
                          <span className="home-recent-name">{inst.name}</span>
                          <span className="home-recent-meta">Minecraft {inst.mcVersion}{inst.presetTitle ? ' · ' + inst.presetTitle : ''}{modsTotal ? ' · ' + modsTotal + ' модов' : ''}</span>
                        </span>
                      </button>
                      <span className={'status-pill ' + st.tone}><span className="status-dot" />{st.label}</span>
                      {inst.installed && !inst.installing ? (
                        <button type="button" className={'btn btn-sm ' + (isRunning ? 'btn-ghost' : 'btn-primary')} disabled={isRunning || !!busyLaunch} onClick={() => launchInstance(inst.id)}>
                          {busyLaunch ? <Spinner size={12} /> : <Play size={12} />}{isRunning ? 'Запущена' : 'Играть'}
                        </button>
                      ) : (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/instances')}>{inst.installing ? 'Установка…' : 'Открыть'}</button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="home-empty">
                <div className="empty-icon"><Boxes size={22} /></div>
                <div className="empty-title">Сборок пока нет</div>
                <div className="empty-text">Установите готовую сборку или соберите свою из любой версии Minecraft.</div>
                <div className="home-empty-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/packs')}><Package size={13} />Готовые сборки</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/versions')}><Layers size={13} />Выбрать версию</button>
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="home-col home-col-side">
          <section className="home-panel account-panel">
            <div className="home-panel-head">
              <div className="kicker"><UserPlus size={13} />Аккаунт</div>
            </div>
            {selectedAccount ? (
              <div className="account-now">
                <Avatar name={selectedAccount.name} size={44} />
                <div className="account-now-text">
                  <div className="account-now-name">{selectedAccount.name}</div>
                  <div className="account-now-sub">Офлайн-аккаунт · выбран для запуска</div>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={openAccounts}>Сменить</button>
              </div>
            ) : (
              <div className="account-now">
                <span className="avatar avatar-empty" style={{ width: 44, height: 44 }}><UserPlus size={18} /></span>
                <div className="account-now-text">
                  <div className="account-now-name">Аккаунт не выбран</div>
                  <div className="account-now-sub">Добавьте ник, чтобы запускать игру</div>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={openAccounts}>Добавить</button>
              </div>
            )}
            {!accounts.length && (
              <div className="home-notice"><CircleAlert size={14} /><span>Без офлайн-аккаунта запуск игры недоступен.</span></div>
            )}
          </section>

          <section className="home-panel eco-panel">
            <div className="home-panel-head">
              <div>
                <div className="kicker"><Puzzle size={13} />Моды</div>
                <h2 className="home-panel-title">Modrinth и CurseForge</h2>
              </div>
            </div>
            <div className="eco-rows">
              <div className="eco-row">
                <SourceLogo source="modrinth" size={24} />
                <div className="eco-row-text"><strong>Modrinth</strong><small>Открытый каталог · ключ не нужен</small></div>
                <span className="badge-soft ok">Доступен</span>
              </div>
              <div className="eco-row">
                <SourceLogo source="curseforge" size={24} />
                <div className="eco-row-text"><strong>CurseForge</strong><small>Официальный API · ключ в настройках</small></div>
                <span className="badge-soft">Настройка</span>
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm eco-cta" onClick={() => navigate('/mods')}><Puzzle size={13} />Открыть каталог модов<ArrowRight size={13} /></button>
            <div className="eco-note"><ShieldCheck size={13} /><span>Файлы проверяются по SHA-1; готовые сборки с модами CurseForge ставятся без ключа.</span></div>
          </section>
        </div>
      </div>
    </div>
  );
}
