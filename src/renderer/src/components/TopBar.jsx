import React from 'react';
import { Sparkles, Layers, Package, Puzzle, Boxes, Settings, ChevronDown, UserPlus, Download, Minus, Square, X } from 'lucide-react';
import { Avatar } from './ui.jsx';
import { BrandMark, Wordmark } from './brand.jsx';
import { buildHash, navigateTo } from '../utils.js';
import { PRESETS } from '@shared/presets.js';

// Верхняя навигация Near Client: бренд, разделы, аккаунт, настройки и оконные кнопки.
// Заменяет прежние боковой сайдбар и отдельную строку заголовка: контент получает всю ширину.
const NAV_ITEMS = [
  { path: '/', label: 'Главная', icon: Sparkles },
  { path: '/versions', label: 'Версии', icon: Layers },
  { path: '/packs', label: 'Сборки', icon: Package, badge: String(PRESETS.length), title: 'Готовые сборки' },
  { path: '/mods', label: 'Моды', icon: Puzzle, badge: 'MR · CF', title: 'Каталог модов' },
  { path: '/instances', label: 'Мои сборки', icon: Boxes, title: 'Мои сборки' }
];

function win(action) {
  try {
    const w = window.nlauncher && window.nlauncher.window;
    if (w && typeof w[action] === 'function') w[action]();
  } catch (e) { /* ignore */ }
}

export default function TopBar({ route, state, onOpenAccounts }) {
  const path = (route && route.path) || '/';
  const accounts = (state && state.accounts) || [];
  const selected = accounts.find((a) => a.id === (state && state.selectedAccountId)) || null;
  const activeTasks = ((state && state.tasks) || []).filter((t) => t.status === 'running').length;
  const running = state && state.running;
  const runningInst = running ? ((state.instances || []).find((i) => i.id === running.instanceId) || null) : null;
  const settingsActive = path === '/settings' || path.startsWith('/settings/');

  return (
    <header className="topbar">
      <a
        className="topbar-brand"
        href={buildHash('/')}
        aria-label="Near Client — на главную"
        onClick={(e) => { e.preventDefault(); navigateTo('/'); }}
      >
        <BrandMark size={34} title="" />
        <Wordmark size={20} showMark={false} />
        <span className="topbar-edition">Minecraft</span>
      </a>

      <nav className="topnav" aria-label="Разделы">
        {NAV_ITEMS.map(({ path: p, label, icon: Icon, badge, title }) => {
          const active = p === '/' ? path === '/' : path === p || path.startsWith(p + '/');
          return (
            <a
              key={p}
              href={buildHash(p)}
              className={'topnav-item' + (active ? ' active' : '')}
              aria-current={active ? 'page' : undefined}
              title={title || label}
              onClick={(e) => { e.preventDefault(); navigateTo(p); }}
            >
              <Icon size={15} strokeWidth={2} />
              <span className="topnav-text">{label}</span>
              {p === '/instances' && activeTasks > 0 && <span className="topnav-badge topnav-badge-task" title="Активные загрузки">{activeTasks}</span>}
              {badge && p !== '/instances' && <span className={'topnav-badge' + (p === '/mods' ? ' topnav-badge-soft' : '')}>{badge}</span>}
            </a>
          );
        })}
      </nav>

      <span className="topbar-spacer" />

      <div className="topbar-side">
        {running && (
          <span className="topbar-run" title={runningInst ? 'Запущено: ' + runningInst.name : 'Игра запущена'}>
            <span className="pulse-dot" />
            <span className="topbar-run-text">В игре{runningInst ? ' · ' + runningInst.name : ''}</span>
          </span>
        )}
        {activeTasks > 0 && (
          <span className="topbar-tasks" title="Активные загрузки">
            <Download size={13} />
            <span>{activeTasks}</span>
          </span>
        )}
        <button type="button" className="account-pill" onClick={onOpenAccounts} title="Аккаунты">
          {selected ? <Avatar name={selected.name} size={26} /> : (
            <span className="avatar avatar-empty" style={{ width: 26, height: 26 }}><UserPlus size={13} /></span>
          )}
          <span className="account-pill-text">
            <span className="account-pill-name">{selected ? selected.name : 'Аккаунт'}</span>
            <span className="account-pill-sub">{selected ? 'офлайн' : 'войти'}</span>
          </span>
          <ChevronDown size={13} />
        </button>
        <a
          href={buildHash('/settings')}
          className={'top-icon-btn' + (settingsActive ? ' active' : '')}
          aria-label="Настройки"
          aria-current={settingsActive ? 'page' : undefined}
          title="Настройки"
          onClick={(e) => { e.preventDefault(); navigateTo('/settings'); }}
        >
          <Settings size={17} />
        </a>
      </div>

      <div className="window-controls topbar-wins">
        <button type="button" className="win-btn" aria-label="Свернуть" title="Свернуть" onClick={() => win('minimize')}><Minus size={15} /></button>
        <button type="button" className="win-btn" aria-label="Развернуть" title="Развернуть" onClick={() => win('toggleMaximize')}><Square size={12.5} /></button>
        <button type="button" className="win-btn close" aria-label="Закрыть" title="Закрыть" onClick={() => win('close')}><X size={16} /></button>
      </div>
    </header>
  );
}
