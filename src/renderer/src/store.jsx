import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isMockActive, errText, navigateTo, parseHash } from './utils.js';
import { mockBridge, mockInitialState, mockVersions } from './mock.js';

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);
const bridge = () => (isMockActive() ? mockBridge : window.nlauncher);

export function AppProvider({ children }) {
  const mock = isMockActive();
  const [state, setState] = useState(mock ? mockInitialState : null);
  const [versions, setVersions] = useState(mock ? mockVersions : null);
  const [bootError, setBootError] = useState('');
  const [toasts, setToasts] = useState([]);
  const [modal, setModal] = useState(null);
  const [logs, setLogs] = useState({});
  const [launchingId, setLaunchingId] = useState(null);
  const tid = useRef(0);
  const logsLoaded = useRef(new Set());
  const stateRef = useRef(state);
  stateRef.current = state;

  const toast = useCallback((level, message) => {
    if (!message) return;
    const id = ++tid.current;
    setToasts((t) => [...t.slice(-3), { id, level, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const closeToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const openModal = useCallback((m) => setModal(m), []);
  const closeModal = useCallback(() => setModal(null), []);
  const notifyError = useCallback((e, prefix) => { toast('error', (prefix ? prefix + ': ' : '') + errText(e)); }, [toast]);

  const refreshState = useCallback(async () => {
    try {
      const s = await bridge().state.get();
      if (s) setState(s);
      return s;
    } catch (e) { return null; }
  }, []);

  useEffect(() => {
    let off;
    try {
      off = bridge().on((ev) => {
        if (!ev || !ev.type) return;
        if (ev.type === 'state' && ev.state) setState(ev.state);
        else if (ev.type === 'toast') toast(ev.level || 'info', ev.message);
        else if (ev.type === 'game-log' && ev.instanceId) {
          setLogs((prev) => {
            const cur = prev[ev.instanceId] || [];
            const next = cur.length >= 600 ? cur.slice(-599).concat(ev.line) : cur.concat(ev.line);
            return { ...prev, [ev.instanceId]: next };
          });
        } else if (ev.type === 'game-exit') {
          refreshState();
          if (ev.code === 0) toast('info', 'Игра завершена');
          else if (ev.code != null) toast('info', 'Игра завершилась с кодом ' + ev.code);
        }
      });
    } catch (e) { /* bridge without events */ }
    return () => { try { if (typeof off === 'function') off(); } catch (e) { /* ignore */ } };
  }, [toast, refreshState]);

  useEffect(() => {
    if (mock) return;
    let alive = true;
    (async () => {
      try {
        const s = await bridge().state.get();
        if (alive && s) setState(s);
      } catch (e) {
        if (alive) setBootError(errText(e));
      }
      try {
        const v = await bridge().versions.list();
        if (alive && v) setVersions(v);
      } catch (e) {
        if (alive) toast('error', 'Не удалось загрузить список версий: ' + errText(e));
      }
    })();
    return () => { alive = false; };
  }, [mock, toast]);

  const reload = useCallback(async () => {
    setBootError('');
    try {
      const [s, v] = await Promise.all([bridge().state.get(), bridge().versions.list().catch(() => null)]);
      if (s) setState(s);
      if (v) setVersions(v);
    } catch (e) { setBootError(errText(e)); }
  }, []);
  const createInstance = useCallback(async (opts) => {
    try {
      const inst = await bridge().instances.create(opts);
      toast('success', 'Установка началась: ' + (inst && inst.name ? inst.name : 'сборка'));
      return inst;
    } catch (e) { toast('error', 'Не удалось создать сборку: ' + errText(e)); return null; }
  }, [toast]);

  const removeInstance = useCallback(async (id) => {
    try { await bridge().instances.remove(id); toast('success', 'Сборка удалена'); return true; }
    catch (e) { toast('error', 'Не удалось удалить сборку: ' + errText(e)); return false; }
  }, [toast]);

  const renameInstance = useCallback(async (id, name) => {
    try { const inst = await bridge().instances.update(id, { name }); return inst; }
    catch (e) { toast('error', 'Не удалось переименовать сборку: ' + errText(e)); return null; }
  }, [toast]);

  const openFolder = useCallback(async (id) => {
    try { await bridge().instances.openFolder(id); }
    catch (e) { toast('error', 'Не удалось открыть папку: ' + errText(e)); }
  }, [toast]);

  const openModsFolder = useCallback(async (id) => {
    try { await bridge().instances.openModsFolder(id); }
    catch (e) { toast('error', 'Не удалось открыть папку mods: ' + errText(e)); }
  }, [toast]);

  const launchInstance = useCallback(async (instanceId) => {
    const s = stateRef.current;
    if (!s) return;
    const inst = s.instances.find((i) => i.id === instanceId);
    if (!inst) { toast('error', 'Сборка не найдена'); return; }
    if (!s.selectedAccountId) { toast('info', 'Добавьте аккаунт, чтобы играть'); setModal({ type: 'accounts' }); return; }
    if (s.running) {
      if (s.running.instanceId === instanceId) toast('info', 'Игра уже запущена');
      else toast('info', 'Сначала остановите запущенную игру');
      return;
    }
    if (!inst.installed || inst.installing) { toast('info', 'Сборка ещё не установлена'); return; }
    setLaunchingId(instanceId);
    try {
      const res = await bridge().launch(instanceId);
      if (res && res.ok === false) toast('error', res.error || 'Не удалось запустить игру');
      else toast('success', 'Игра запускается');
    } catch (e) { toast('error', 'Не удалось запустить игру: ' + errText(e)); }
    finally { setLaunchingId(null); }
  }, [toast]);

  const killGame = useCallback(async () => {
    try { await bridge().kill(); toast('info', 'Игра остановлена'); }
    catch (e) { toast('error', 'Не удалось остановить игру: ' + errText(e)); }
  }, [toast]);

  const cancelTask = useCallback(async (taskId) => {
    try { await bridge().tasks.cancel(taskId); }
    catch (e) { toast('error', 'Не удалось отменить задачу: ' + errText(e)); }
  }, [toast]);

  const updateSettings = useCallback(async (patch) => {
    setState((prev) => (prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev));
    try {
      const s = await bridge().settings.update(patch);
      if (s) setState((prev) => (prev ? { ...prev, settings: s } : prev));
    } catch (e) {
      toast('error', 'Не удалось сохранить настройки: ' + errText(e));
      refreshState();
    }
  }, [toast, refreshState]);

  const detectJava = useCallback(async () => {
    try { const r = await bridge().settings.detectJava(); return Array.isArray(r) ? r : []; }
    catch (e) { toast('error', 'Не удалось найти Java: ' + errText(e)); return []; }
  }, [toast]);

  const pickJavaFile = useCallback(async () => {
    try {
      const p = await bridge().settings.pickFile();
      if (p) await updateSettings({ javaPath: p });
    } catch (e) { toast('error', 'Не удалось выбрать файл: ' + errText(e)); }
  }, [toast, updateSettings]);

  const addAccount = useCallback(async (name) => {
    try {
      const acc = await bridge().accounts.add(name);
      await refreshState();
      return { ok: true, account: acc };
    } catch (e) { toast('error', errText(e)); return { ok: false, error: errText(e) }; }
  }, [toast, refreshState]);

  const selectAccount = useCallback(async (id) => {
    try { await bridge().accounts.select(id); await refreshState(); }
    catch (e) { toast('error', 'Не удалось выбрать аккаунт: ' + errText(e)); }
  }, [toast, refreshState]);

  const removeAccount = useCallback(async (id) => {
    try { await bridge().accounts.remove(id); await refreshState(); }
    catch (e) { toast('error', 'Не удалось удалить аккаунт: ' + errText(e)); }
  }, [toast, refreshState]);

  const ensureLogs = useCallback(async (instanceId) => {
    if (!instanceId || logsLoaded.current.has(instanceId)) return;
    logsLoaded.current.add(instanceId);
    try {
      const lines = await bridge().logs.get(instanceId);
      if (Array.isArray(lines)) setLogs((prev) => ({ ...prev, [instanceId]: prev[instanceId] && prev[instanceId].length ? prev[instanceId] : lines }));
    } catch (e) { logsLoaded.current.delete(instanceId); toast('error', 'Не удалось загрузить логи: ' + errText(e)); }
  }, [toast]);

  const loadLoaders = useCallback(async (mcVersion) => {
    try { return await bridge().versions.loaders(mcVersion); }
    catch (e) { toast('error', 'Не удалось загрузить список загрузчиков: ' + errText(e)); return null; }
  }, [toast]);
  const deepLinkDone = useRef(false);
  useEffect(() => {
    if (deepLinkDone.current || !state) return;
    deepLinkDone.current = true;
    const params = parseHash().params;
    const m = params.get('modal');
    if (m === 'accounts') setModal({ type: 'accounts' });
    else if (m === 'console') {
      const wanted = params.get('instance');
      const known = wanted && (state.instances || []).some((i) => i.id === wanted);
      const target = (known ? wanted : null)
        || (state.running && state.running.instanceId)
        || ((state.instances || []).find((i) => i.installed && !i.installing) || {}).id;
      if (target) setModal({ type: 'console', instanceId: target });
    }
  }, [state]);
  const openConsole = useCallback((instanceId) => setModal({ type: 'console', instanceId }), []);
  const openAccounts = useCallback(() => setModal({ type: 'accounts' }), []);
  const confirm = useCallback((opts) => setModal({ type: 'confirm', ...opts }), []);
  const openDataDir = useCallback(async () => {
    const dir = stateRef.current && stateRef.current.dataDir;
    if (isMockActive()) { toast('info', 'Папка данных: ' + (dir || '—')); return; }
    try { await bridge().openExternal('file:///' + String(dir || '').replace(/\\/g, '/')); }
    catch (e) { toast('error', 'Не удалось открыть папку: ' + errText(e)); }
  }, [toast]);

  const searchMods = useCallback(async (opts) => {
    return bridge().mods.search(opts || {});
  }, []);
  const installMod = useCallback(async (instanceId, mod) => {
    try {
      const res = await bridge().mods.install(instanceId, mod || {});
      toast('info', 'Установка мода: ' + (mod && (mod.title || mod.name || mod.slug) ? (mod.title || mod.name || mod.slug) : 'мод'));
      return res;
    } catch (e) { toast('error', 'Не удалось установить мод: ' + errText(e)); return null; }
  }, [toast]);
  const openExternal = useCallback(async (url) => {
    try { await bridge().openExternal(url); } catch (e) { toast('error', 'Не удалось открыть ссылку'); }
  }, [toast]);

  const value = useMemo(() => ({
    mock, state, versions, bootError, toasts, modal, logs, launchingId,
    toast, closeToast, openModal, closeModal, notifyError, reload, navigate: navigateTo,
    createInstance, removeInstance, renameInstance, openFolder, openModsFolder, launchInstance, killGame,
    cancelTask, updateSettings, detectJava, pickJavaFile, addAccount, selectAccount, removeAccount,
    ensureLogs, loadLoaders, openConsole, openAccounts, confirm, openDataDir,
    searchMods, installMod, openExternal
  }), [mock, state, versions, bootError, toasts, modal, logs, launchingId, toast, closeToast, openModal, closeModal, notifyError, reload,
    createInstance, removeInstance, renameInstance, openFolder, openModsFolder, launchInstance, killGame, cancelTask, updateSettings,
    detectJava, pickJavaFile, addAccount, selectAccount, removeAccount, ensureLogs, loadLoaders, openConsole, openAccounts, confirm, openDataDir, searchMods, installMod, openExternal]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
