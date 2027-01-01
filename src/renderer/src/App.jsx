import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './store.jsx';
import { parseHash, navigateTo, buildHash } from './utils.js';
import TopBar from './components/TopBar.jsx';
import TasksDock from './components/TasksDock.jsx';
import Toasts from './components/Toasts.jsx';
import ModalHost from './components/Modals.jsx';
import { BrandLockup } from "./components/brand.jsx";
import { Spinner } from "./components/ui.jsx";
import Home from './pages/Home.jsx';
import Versions from './pages/Versions.jsx';
import Instances from './pages/Instances.jsx';
import Settings from './pages/Settings.jsx';
import Packs from './pages/Packs.jsx';
import Mods from './pages/Mods.jsx';

const KNOWN_ROUTES = ['/', '/versions', '/instances', '/settings', '/packs', '/mods'];

function BootScreen({ error, onRetry }) {
  return (
    <div className="boot">
      <div className="boot-glow" aria-hidden="true" />
      <div className="boot-brand">
        <BrandLockup size={94} />
      </div>
      <div className="boot-tagline">Near Client · Minecraft Launcher</div>
      {error ? (
        <div className="boot-error">
          <div className="boot-error-title">Не удалось запустить лаунчер</div>
          <div className="boot-error-text">{error}</div>
          <button type="button" className="btn btn-primary" onClick={onRetry}>Повторить</button>
        </div>
      ) : (
        <div className="boot-loading"><Spinner size={16} accent /><span>Загрузка…</span></div>
      )}
    </div>
  );
}

function Shell() {
  const { state, bootError, reload, openAccounts } = useApp();
  const [route, setRoute] = useState(() => parseHash());

  useEffect(() => {
    const onChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  useEffect(() => {
    if (!route.path || route.path === '') {
      history.replaceState(null, '', buildHash('/'));
      setRoute(parseHash());
      return;
    }
    if (!KNOWN_ROUTES.includes(route.path)) {
      navigateTo('/');
      setRoute(parseHash());
    }
  }, [route.path]);

  if (!state) {
    return (
      <div className="app app-boot">
        <BootScreen error={bootError} onRetry={reload} />
      </div>
    );
  }

  const path = route.path;
  const tasks = state.tasks || [];
  const dockBusy = tasks.some((t) => t.status === 'running' || t.status === 'error');
  let page;
  if (path === '/versions') page = <Versions route={route} />;
  else if (path === '/packs') page = <Packs route={route} />;
  else if (path === '/mods') page = <Mods route={route} />;
  else if (path === '/instances') page = <Instances />;
  else if (path === '/settings') page = <Settings />;
  else page = <Home />;

  return (
    <div className="app">
      <TopBar route={route} state={state} onOpenAccounts={openAccounts} />
      <main className={'main' + (dockBusy ? ' has-dock' : '')} key={path}>{page}</main>
      <TasksDock />
      <ModalHost />
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
