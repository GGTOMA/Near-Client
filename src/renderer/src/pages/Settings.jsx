import React, { useEffect, useRef, useState } from 'react';
import {
  Settings as SettingsIcon, Coffee, Cpu, Monitor, Rocket, Info, FolderOpen, RefreshCw,
  Check, UserPlus, ShieldCheck, Search, Download, KeyRound, ExternalLink
} from 'lucide-react';
import { useApp } from '../store.jsx';
import { Card, Spinner, Toggle, IconTile } from '../components/ui.jsx';
import AccountsManager from '../components/AccountsManager.jsx';
import { formatRam, formatBytes } from '../utils.js';

const RAM_MIN = 1024;
const RAM_MAX = 16384;
const RAM_STEP = 512;

export default function Settings() {
  const { state, updateSettings, detectJava, pickJavaFile, openDataDir, openExternal } = useApp();
  const settings = (state && state.settings) || {};
  const [ram, setRam] = useState(settings.ramMb || 4096);
  const [javaPath, setJavaPath] = useState(settings.javaPath || '');
  const [detected, setDetected] = useState(null);
  const [detecting, setDetecting] = useState(false);
  const [jvm, setJvm] = useState(settings.jvmArgs || '');
  const [winW, setWinW] = useState(String(settings.windowWidth || 1280));
  const [winH, setWinH] = useState(String(settings.windowHeight || 720));
  const [cfKey, setCfKey] = useState(settings.curseforgeApiKey || '');
  const [cfBusy, setCfBusy] = useState(false);
  const ramTimer = useRef(null);
  const jvmFocused = useRef(false);
  const detectedOnce = useRef(false);
  const alive = useRef(true);

  useEffect(() => () => { alive.current = false; if (ramTimer.current) clearTimeout(ramTimer.current); }, []);

  useEffect(() => { setRam(settings.ramMb || 4096); }, [settings.ramMb]);
  useEffect(() => { setJavaPath(settings.javaPath || ''); }, [settings.javaPath]);
  useEffect(() => { if (!jvmFocused.current) setJvm(settings.jvmArgs || ''); }, [settings.jvmArgs]);
  useEffect(() => { setWinW(String(settings.windowWidth || 1280)); }, [settings.windowWidth]);
  useEffect(() => { setWinH(String(settings.windowHeight || 720)); }, [settings.windowHeight]);
  useEffect(() => { setCfKey(settings.curseforgeApiKey || ''); }, [settings.curseforgeApiKey]);

  const runDetect = async () => {
    setDetecting(true);
    const list = await detectJava();
    if (!alive.current) return;
    setDetected(Array.isArray(list) ? list : []);
    setDetecting(false);
  };

  useEffect(() => {
    if (detectedOnce.current) return;
    detectedOnce.current = true;
    runDetect();
  }, []);

  const cfIntegr = (state && state.integrations && state.integrations.curseforge) || {};
  const cfConfigured = !!(cfIntegr.configured || String(settings.curseforgeApiKey || '').trim());
  const cfDirty = cfKey.trim() !== String(settings.curseforgeApiKey || '').trim();
  const saveCfKey = async () => {
    if (cfBusy) return;
    setCfBusy(true);
    try { await updateSettings({ curseforgeApiKey: cfKey.trim() }); }
    finally { setCfBusy(false); }
  };

  const commitRam = (value) => {
    const v = Math.max(RAM_MIN, Math.min(RAM_MAX, Math.round(Number(value) || 4096)));
    updateSettings({ ramMb: v });
  };
  const onRamChange = (e) => {
    const v = Number(e.target.value);
    setRam(v);
    if (ramTimer.current) clearTimeout(ramTimer.current);
    ramTimer.current = setTimeout(() => { ramTimer.current = null; commitRam(v); }, 260);
  };

  const commitJavaPath = (value) => {
    const v = String(value || '').trim();
    if (v !== (settings.javaPath || '')) updateSettings({ javaPath: v });
  };

  const commitJvm = () => {
    jvmFocused.current = false;
    const v = jvm.trim();
    if (v !== (settings.jvmArgs || '')) updateSettings({ jvmArgs: v });
  };

  const commitSize = () => {
    const w = Math.max(320, Math.min(7680, Math.round(Number(winW) || 1280)));
    const h = Math.max(240, Math.min(4320, Math.round(Number(winH) || 720)));
    setWinW(String(w));
    setWinH(String(h));
    if (w !== settings.windowWidth || h !== settings.windowHeight) updateSettings({ windowWidth: w, windowHeight: h });
  };

  const manual = !!(settings.javaPath && settings.javaPath.trim());
  const ramPct = Math.round(((ram - RAM_MIN) / (RAM_MAX - RAM_MIN)) * 100);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Настройки</h1>
          <p className="page-sub">Java, память, окно игры и поведение лаунчера.</p>
        </div>
      </div>

      <div className="settings-page">
        <Card icon={<UserPlus size={17} />} title="Аккаунт" desc="Офлайн-аккаунт для входа в игру. Можно добавить несколько и переключаться.">
          <AccountsManager />
        </Card>

        <Card icon={<Coffee size={17} />} title="Java" desc="Лаунчер сам скачает нужную версию Java (8, 17, 21 или 25) при первой установке Forge или запуске игры.">
          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">Автоматически скачивать Java</div>
              <div className="setting-desc">Подходящий runtime (Temurin JRE) загружается в папку лаунчера и используется только для Minecraft.</div>
            </div>
            <div className="setting-control">
              <Toggle checked={!!settings.autoDownloadJava} label="Автоматически скачивать Java"
                onChange={(v) => updateSettings({ autoDownloadJava: v })} />
            </div>
          </div>

          <div className="field">
            <div className="setting-row col">
              <div className="setting-text">
                <div className="setting-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  Путь к Java
                  {manual && (
                    <span className="badge-soft"><ShieldCheck size={12} />Вручную</span>
                  )}
                </div>
                <div className="setting-desc">Оставьте пустым — лаунчер найдёт или скачает Java сам. Укажите java.exe или javaw.exe, чтобы использовать конкретную установку.</div>
              </div>
              <div className="input-row">
                <input type="text" className="mono" value={javaPath} placeholder="Автоопределение (пусто = автоматически)"
                  aria-label="Путь к Java" spellCheck={false}
                  onChange={(e) => setJavaPath(e.target.value)}
                  onBlur={(e) => commitJavaPath(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitJavaPath(e.target.value); e.currentTarget.blur(); } }} />
                {javaPath && (
                  <button type="button" className="btn btn-sm btn-ghost" title="Сбросить путь" onClick={() => { setJavaPath(''); updateSettings({ javaPath: '' }); }}>Сбросить</button>
                )}
                <button type="button" className="btn btn-sm" onClick={pickJavaFile}><FolderOpen size={14} />Обзор…</button>
              </div>
            </div>
          </div>

          <div className="setting-row col">
            <div className="setting-row" style={{ width: '100%' }}>
              <div className="setting-text">
                <div className="setting-title">Найденные установки Java</div>
                <div className="setting-desc">Нажмите на строку, чтобы использовать эту Java для запуска.</div>
              </div>
              <div className="setting-control">
                <button type="button" className="btn btn-sm" onClick={runDetect} disabled={detecting}>
                  {detecting ? <Spinner size={13} /> : <RefreshCw size={13} />}Автоопределение
                </button>
              </div>
            </div>
            {detecting && !detected && (
              <div className="java-empty"><Spinner size={14} accent /> Поиск установленной Java…</div>
            )}
            {detected && detected.length === 0 && !detecting && (
              <div className="java-empty"><Info size={14} /> Java не найдена. Установите Java или включите автоматическую загрузку.</div>
            )}
            {detected && detected.length > 0 && (
              <div className="java-list">
                {detected.map((j) => {
                  const selected = manual && settings.javaPath === j.path;
                  return (
                    <button type="button" key={j.path} className={'java-row' + (selected ? ' selected' : '')}
                      title={j.path} onClick={() => updateSettings({ javaPath: j.path })}>
                      <span className="java-major">Java {j.major}</span>
                      <span className="java-meta">
                        <span className="java-path" style={{ display: 'block' }}>{j.path}</span>
                        <span className="java-source">{[j.version, j.source].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="java-pick">{selected ? <Check size={15} /> : <Download size={14} />}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {detecting && detected && detected.length > 0 && (
              <div className="java-source" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Spinner size={11} accent /> Обновляем список…</div>
            )}
          </div>
        </Card>

        <Card icon={<Cpu size={17} />} title="Производительность" desc="Сколько оперативной памяти выделять игре и дополнительные параметры JVM.">
          <div>
            <div className="ram-head">
              <div className="setting-title">Оперативная память</div>
              <div className="ram-val">{formatRam(ram)}</div>
            </div>
            <input type="range" className="slider" min={RAM_MIN} max={RAM_MAX} step={RAM_STEP} value={ram}
              style={{ '--fill': ramPct + '%' }} aria-label="Оперативная память"
              onChange={onRamChange} />
            <div className="ram-scale"><span>1 ГБ</span><span>8 ГБ</span><span>16 ГБ</span></div>
            <div className="setting-desc" style={{ marginTop: 8 }}>
              Больше памяти — стабильнее моды и шейдеры. Не выделяйте больше, чем свободно на компьютере: рекомендуем 4–8 ГБ.
            </div>
          </div>
          <div className="setting-row col">
            <div className="setting-text">
              <div className="setting-title">Аргументы JVM</div>
              <div className="setting-desc">Например: -XX:+UseG1GC -Dsun.rmi.dgc.server.gcInterval=2147483646. Применяются при следующем запуске.</div>
            </div>
            <div className="input-row">
              <input type="text" className="mono" value={jvm} placeholder="-XX:+UseG1GC"
                aria-label="Аргументы JVM" spellCheck={false}
                onFocus={() => { jvmFocused.current = true; }}
                onChange={(e) => setJvm(e.target.value)}
                onBlur={commitJvm}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
            </div>
          </div>
        </Card>

        <Card icon={<Monitor size={17} />} title="Окно игры" desc="Размер окна Minecraft при запуске. Полноэкранный режим включает игру на весь экран.">
          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">Размер окна</div>
              <div className="setting-desc">Ширина и высота окна игры в пикселях.</div>
            </div>
            <div className="setting-control size-inputs">
              <input type="number" className="mono" min="320" max="7680" value={winW} aria-label="Ширина окна"
                onChange={(e) => setWinW(e.target.value)} onBlur={commitSize}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
              <span className="x">×</span>
              <input type="number" className="mono" min="240" max="4320" value={winH} aria-label="Высота окна"
                onChange={(e) => setWinH(e.target.value)} onBlur={commitSize}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">Полноэкранный режим</div>
              <div className="setting-desc">Запускать игру на весь экран. Можно переключить в игре клавишей F11.</div>
            </div>
            <div className="setting-control">
              <Toggle checked={!!settings.fullscreen} label="Полноэкранный режим" onChange={(v) => updateSettings({ fullscreen: v })} />
            </div>
          </div>
        </Card>

        <Card icon={<Rocket size={17} />} title="Поведение" desc="Что делать лаунчеру во время игры.">
          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">Закрывать лаунчер при запуске игры</div>
              <div className="setting-desc">Лаунчер спрячется в трей-область (окно скроется) и снова появится, когда игра завершится. Если выключено — окно останется открытым.</div>
            </div>
            <div className="setting-control">
              <Toggle checked={!!settings.closeOnPlay} label="Закрывать лаунчер при запуске игры" onChange={(v) => updateSettings({ closeOnPlay: v })} />
            </div>
          </div>
        </Card>

        <Card icon={<KeyRound size={17} />} title="Доступ к CurseForge" desc="Официальный API для поиска и установки модов с CurseForge. Ключ хранится локально в настройках лаунчера.">
          <div className="cf-setting">
            <div className="cf-setting-state">
              <span className={'badge-soft' + (cfConfigured ? ' ok' : ' warn')}>
                {cfConfigured ? <><Check size={12} />Ключ добавлен</> : <><Info size={12} />Ключ не задан</>}
              </span>
              <span className="setting-desc">
                {cfConfigured
                  ? (cfIntegr.keyFromEnv ? 'Используется переменная окружения CURSEFORGE_API_KEY — ключ из настроек не требуется.' : 'Каталог модов CurseForge доступен на странице «Моды».')
                  : 'Modrinth и готовые сборки работают без ключа. Ключ нужен только для поиска и установки отдельных модов с CurseForge.'}
              </span>
            </div>
            <div className="cf-key-row">
              <div className="cf-key-field">
                <KeyRound size={14} />
                <input type="password" className="cf-key-input mono" value={cfKey} maxLength={200} spellCheck={false} autoComplete="off"
                  placeholder="Вставьте API-ключ CurseForge…" aria-label="API-ключ CurseForge"
                  onChange={(e) => setCfKey(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && cfDirty) saveCfKey(); }} />
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={saveCfKey} disabled={!cfDirty || cfBusy}>
                {cfBusy ? <Spinner size={13} /> : <Check size={13} />}Сохранить
              </button>
            </div>
            <div className="abort-note cf-key-note">
              <Info size={13} />
              <span>Бесплатный ключ создаётся в консоли CurseForge: <button type="button" className="link-btn" onClick={() => openExternal('https://console.curseforge.com/')}>console.curseforge.com<ExternalLink size={11} /></button>. После сохранения вернитесь в раздел «Моды» — каталог CurseForge откроется автоматически. Ключ не передаётся третьим лицам и используется только для запросов к официальному API CurseForge.</span>
            </div>
          </div>
        </Card>

        <Card icon={<Info size={17} />} title="О программе" desc="Near Client — лаунчер Minecraft: версии, загрузчики, сборки и моды.">
          <div className="about-row">
            <div>
              <div className="setting-title">Near Client <span className="mono about-ver">v{state ? state.appVersion : '1.0.0'}</span></div>
              <div className="setting-desc">Vanilla · Fabric · Quilt · Forge · NeoForge · офлайн-аккаунты</div>
            </div>
            <span className="badge-soft"><ShieldCheck size={12} />Офлайн-режим</span>
          </div>
          <div className="setting-row col">
            <div className="setting-text">
              <div className="setting-title">Папка данных</div>
              <div className="setting-desc">Здесь хранятся версии, библиотеки, сборки, логи и Java. Можно открыть в проводнике.</div>
            </div>
            <div className="about-row" style={{ width: '100%' }}>
              <div className="data-dir" style={{ flex: '1 1 320px', minWidth: 0 }}>{state ? state.dataDir : '—'}</div>
              <button type="button" className="btn btn-sm" onClick={openDataDir}><FolderOpen size={14} />Открыть папку</button>
            </div>
          </div>
          <div className="abort-note">
            <Info size={13} />
            <span>Аккаунты офлайн: вход выполняется без пароля и подходит для одиночной игры и локальных серверов. Для игры на официальных серверах нужен лицензионный аккаунт Mojang — он не поддерживается.</span>
          </div>
        </Card>
      </div>
    </div>
  );
}
