import React, { useMemo, useState } from 'react';
import {
  Play, Square, FolderOpen, Terminal, Pencil, Trash2, Check, X, Boxes, Layers, Package, Puzzle,
  Download, ArrowRight, TriangleAlert, RefreshCw, Clock
} from 'lucide-react';
import { getPreset } from '@shared/presets.js';
import { useApp } from '../store.jsx';
import { LoaderBadge, LoaderLogo, SourceLogo, Spinner, EmptyState, Progress } from '../components/ui.jsx';
import { LOADER_COLORS, LOADER_LABELS } from '../components/brand.jsx';
import { buildHash, formatRelative, rgba, taskPercent, countLabel } from '../utils.js';

function instModsSummary(inst) {
  const presetMods = (inst.mods || []).length;
  const installed = inst.modsInstalled == null ? null : Number(inst.modsInstalled) || 0;
  const user = (inst.userMods || []).length;
  // Автоматические зависимости (для модов сборки или добавленных вручную):
  // в новых сборках они уже входят в mods, в старых — докачиваются при первом запуске.
  const autoDeps = (inst.depMods || []).length;
  if (!presetMods && !user) return null;
  return { presetMods, installed, user, autoDeps };
}

export default function Instances() {
  const {
    state, navigate, launchInstance, killGame, openFolder, openModsFolder, removeInstance,
    renameInstance, openConsole, confirm, launchingId, createInstance
  } = useApp();
  const instances = (state && state.instances) || [];
  const running = state && state.running;
  const tasks = (state && state.tasks) || [];
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState('');
  const [busyId, setBusyId] = useState('');
  const [reinstallingId, setReinstallingId] = useState('');

  const totals = useMemo(() => {
    let mods = 0;
    let installed = 0;
    for (const inst of instances) {
      if (inst.installed) installed += 1;
      const base = inst.modsInstalled != null ? Number(inst.modsInstalled) || 0 : (inst.installed ? (inst.mods || []).length : 0);
      mods += base + ((inst.userMods || []).length) + ((inst.depMods || []).length);
    }
    return { mods, installed };
  }, [instances]);

  const startRename = (inst) => { setEditingId(inst.id); setDraft(inst.name); };
  const cancelRename = () => { setEditingId(null); setDraft(''); };
  const saveRename = async (inst) => {
    const name = draft.trim();
    if (!name || name === inst.name) { cancelRename(); return; }
    setBusyId(inst.id);
    const updated = await renameInstance(inst.id, name);
    setBusyId('');
    if (updated) cancelRename();
  };
  // Старая сборка из каталога (другой Minecraft/загрузчик) не может обновиться
  // на месте: моды разных версий несовместимы. Пересоздаём её из актуального
  // описания каталога; сохранения при этом удаляются — предупреждаем честно.
  const askReinstall = (inst) => {
    const preset = inst.presetId ? getPreset(inst.presetId) : null;
    if (!preset) return;
    confirm({
      title: 'Обновить сборку?',
      message: 'В каталоге сборка «' + (inst.presetTitle || preset.title) + '» теперь на ' + preset.mcVersion + ' ' + (LOADER_LABELS[preset.loader] || preset.loader) + ', а установленная версия — на ' + inst.mcVersion + ' ' + (LOADER_LABELS[inst.loader] || inst.loader) + '. Моды разных версий несовместимы, поэтому сборка будет удалена и установлена заново. Сохранения и добавленные вручную моды из старой сборки будут потеряны.',
      confirmLabel: 'Обновить сборку',
      danger: true,
      onConfirm: async () => {
        setReinstallingId(inst.id);
        try {
          const ok = await removeInstance(inst.id);
          if (ok) await createInstance({ presetId: preset.id });
        } finally {
          setReinstallingId('');
        }
      }
    });
  };
  const askRemove = (inst) => {
    confirm({
      title: 'Удалить сборку?',
      message: 'Сборка «' + inst.name + '» и все её файлы (включая моды и сохранения) будут удалены без возможности восстановления.',
      confirmLabel: 'Удалить сборку',
      danger: true,
      onConfirm: () => removeInstance(inst.id)
    });
  };

  return (
    <div className="page instances-page">
      <div className="page-head">
        <div>
          <div className="kicker"><Boxes size={13} />Мои сборки</div>
          <h1 className="page-title">Сборки</h1>
          <p className="page-sub">Здесь живут установленные версии, готовые наборы и добавленные вручную моды. Запускайте игру, открывайте папки или подключайте новые моды.</p>
        </div>
        <div className="page-actions">
          <a className="btn btn-ghost" href={buildHash('/versions')} onClick={(e) => { e.preventDefault(); navigate('/versions'); }}><Layers size={15} />Версии</a>
          <a className="btn btn-primary" href={buildHash('/packs')} onClick={(e) => { e.preventDefault(); navigate('/packs'); }}><Package size={15} />Готовые сборки</a>
        </div>
      </div>

      {instances.length > 0 && (
        <div className="inst-stats">
          <div className="stat-tile"><span className="stat-num">{instances.length}</span><span className="stat-label">всего сборок</span></div>
          <div className="stat-tile"><span className="stat-num">{totals.installed}</span><span className="stat-label">готовы к игре</span></div>
          <div className="stat-tile"><span className="stat-num">{totals.mods}</span><span className="stat-label">модов установлено</span></div>
          <div className="inst-stats-hint"><Puzzle size={14} /><span>Моды можно добавлять из каталога Modrinth и CurseForge — кнопка «Добавить моды» в карточке сборки.</span></div>
        </div>
      )}

      {!instances.length ? (
        <EmptyState icon={<Boxes size={28} />} title="Сборок пока нет"
          text="Установите готовую сборку из каталога или создайте свою: выберите версию Minecraft и загрузчик — лаунчер сам скачает всё нужное."
          action={<div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={() => navigate('/packs')}><Package size={15} />Готовые сборки</button>
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/versions')}><Layers size={15} />Выбрать версию</button>
          </div>} />
      ) : (
        <div className="instances-grid">
          {instances.map((inst) => {
            const isRunning = !!(running && running.instanceId === inst.id);
            const preset = inst.presetId ? getPreset(inst.presetId) : null;
            const loaderColor = LOADER_COLORS[inst.loader] || LOADER_COLORS.vanilla;
            const task = tasks.filter((t) => t.instanceId === inst.id && t.status === 'running' && t.kind !== 'launch').pop() || null;
            const pct = task ? taskPercent(task) : null;
            const launching = launchingId === inst.id;
            const editing = editingId === inst.id;
            const summary = instModsSummary(inst);
            const warnings = Array.isArray(inst.modWarnings) ? inst.modWarnings : [];
            const userMods = Array.isArray(inst.userMods) ? inst.userMods : [];
            const disabledMods = Array.isArray(inst.disabledMods) ? inst.disabledMods : [];
            const canMods = inst.installed && !inst.installing && inst.loader !== 'vanilla';
            const statusTone = isRunning ? 'running' : inst.installing ? 'installing' : inst.installed ? 'ok' : 'idle';
            const statusLabel = isRunning ? 'Запущена' : inst.installing ? (pct == null ? 'Установка…' : 'Установка ' + pct + '%') : inst.installed ? 'Готова' : 'Не установлена';
            return (
              <article className={'inst-card' + (isRunning ? ' is-running' : '') + (inst.installing ? ' is-installing' : '')} key={inst.id}>
                <div className="inst-head">
                  <span className="inst-loader-tile" style={{ color: loaderColor, background: rgba(loaderColor, 0.1), borderColor: rgba(loaderColor, 0.26) }}>
                    <LoaderLogo loader={inst.loader} size={23} />
                  </span>
                  <div className="inst-name-wrap">
                    {editing ? (
                      <div className="inst-rename-row">
                        <input className="rename-input" value={draft} autoFocus maxLength={64}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') saveRename(inst); if (e.key === 'Escape') cancelRename(); }}
                          aria-label="Новое имя сборки" />
                        <button type="button" className="icon-btn inst-rename-ok" onClick={() => saveRename(inst)} disabled={busyId === inst.id || !draft.trim()} title="Сохранить" aria-label="Сохранить имя">{busyId === inst.id ? <Spinner size={13} /> : <Check size={15} />}</button>
                        <button type="button" className="icon-btn" onClick={cancelRename} title="Отмена" aria-label="Отменить переименование"><X size={15} /></button>
                      </div>
                    ) : (
                      <h3 className="inst-name">{inst.name}</h3>
                    )}
                    <div className="inst-sub">
                      <span>Minecraft <span className="mono">{inst.mcVersion}</span></span>
                      <span className="dot-sep">·</span>
                      <span>{LOADER_LABELS[inst.loader] || inst.loader}{inst.loaderVersion ? ' ' + inst.loaderVersion : ''}</span>
                      {inst.lastPlayed && <><span className="dot-sep">·</span><span title={formatRelative(inst.lastPlayed)}>играли {formatRelative(inst.lastPlayed)}</span></>}
                    </div>
                  </div>
                  <span className={'status-pill ' + statusTone}><span className="status-dot" />{statusLabel}</span>
                </div>

                {(preset || inst.presetCategory) && (
                  <div className="inst-preset-row">
                    <span className="inst-preset-chip" style={preset ? { color: preset.accent, borderColor: rgba(preset.accent, 0.32), background: rgba(preset.accent, 0.09) } : undefined}>
                      <Puzzle size={12} />Сборка «{inst.presetTitle || (preset && preset.title) || 'Готовая'}»
                    </span>
                    {inst.presetCategory && <span className="inst-cat">{inst.presetCategory}</span>}
                  </div>
                )}

                <div className="inst-badges">
                  <LoaderBadge loader={inst.loader} version={inst.loaderVersion} size={13} />
                  <span className="inst-chip"><Layers size={12} /><span className="mono">{inst.mcVersion}</span></span>
                  {summary && (
                    <span className="inst-chip" title="Моды готовой сборки (включая зависимости), добавленные вручную и автоматические зависимости">
                      <Puzzle size={12} />
                      {summary.installed == null ? (summary.user + ' ' + (summary.user === 1 ? 'мод' : 'модов')) : (summary.installed + ' / ' + summary.presetMods + ' модов сборки')}
                      {summary.user > 0 && summary.presetMods > 0 && <span className="inst-chip-extra">+{summary.user}</span>}
                      {summary.autoDeps > 0 && <span className="inst-chip-extra" title="Зависимости, докачанные автоматически">+{summary.autoDeps} завис.</span>}
                    </span>
                  )}
                </div>

                {inst.installing && task && (
                  <div className="inst-progress">
                    <div className="inst-progress-head">
                      <span><Spinner size={12} accent />{task.kind === 'mods' ? task.title : (task.title || 'Установка сборки')}</span>
                      <span className="mono">{pct == null ? '…' : pct + '%'}</span>
                    </div>
                    <Progress value={pct} />
                    {task.stage && <div className="inst-progress-stage">{task.stage}</div>}
                  </div>
                )}

                {!inst.installing && userMods.length > 0 && (
                  <div className="inst-usermods">
                    <span className="inst-usermods-label"><Puzzle size={12} />Добавлены вами:</span>
                    <div className="inst-usermods-list">
                      {userMods.slice(0, 4).map((m, i) => (
                        <span className="inst-usermod" key={(m.slug || 'mod') + i} title={m.title || m.slug}>
                          <SourceLogo source={m.source === 'curseforge' ? 'curseforge' : 'modrinth'} size={11} />
                          <span className="truncate">{m.title || m.slug}</span>
                        </span>
                      ))}
                      {userMods.length > 4 && <span className="inst-usermod inst-usermod-more">+{userMods.length - 4}</span>}
                    </div>
                  </div>
                )}

                {disabledMods.length > 0 && (
                  <div className="inst-compat" title={disabledMods.map((m) => (m.title || m.slug || 'мод') + (m.reason ? ': ' + m.reason : '')).join('\n')}>
                    <TriangleAlert size={14} />
                    <span>Для совместимости отключено: {disabledMods.map((m) => '«' + (m.title || m.slug || 'мод') + '»').join(', ')}. {(disabledMods[0] && disabledMods[0].reason) || 'Конфликт модов.'} Файл перенесён в mods-disabled.</span>
                  </div>
                )}

                {inst.presetOutdated && preset && inst.presetId && (
                  <div className="inst-outdated">
                    <div className="inst-outdated-text">
                      <RefreshCw size={14} />
                      <span>В каталоге сборка обновлена: теперь <b>Minecraft {preset.mcVersion} · {LOADER_LABELS[preset.loader] || preset.loader}</b>. Установленная версия — {inst.mcVersion} · {LOADER_LABELS[inst.loader] || inst.loader}; обновите её, чтобы получить актуальный состав модов.</span>
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => askReinstall(inst)} disabled={reinstallingId === inst.id}>
                      {reinstallingId === inst.id ? <Spinner size={12} /> : <RefreshCw size={13} />}Обновить сборку
                    </button>
                  </div>
                )}

                {warnings.length > 0 && (
                  <div className="inst-warnings" title={warnings.map((w) => (w.title || w.slug || 'мод') + (w.error ? ': ' + w.error : '')).join('\n')}>
                    <TriangleAlert size={14} />
                    <span>Не удалось скачать моды или зависимости ({warnings.length}): {warnings.slice(0, 2).map((w) => '«' + (w.title || w.slug || '?') + '»').join(', ')}{warnings.length > 2 ? ' и ещё ' + (warnings.length - 2) : ''}. Наведите, чтобы увидеть причины.</span>
                  </div>
                )}

                <div className="inst-actions">
                  {isRunning ? (
                    <button type="button" className="btn btn-danger btn-play-sm" onClick={() => killGame()}><Square size={13} fill="currentColor" />Остановить</button>
                  ) : inst.installing ? (
                    <button type="button" className="btn btn-ghost btn-play-sm" disabled><Spinner size={12} accent />Установка…</button>
                  ) : inst.installed ? (
                    <button type="button" className="btn btn-primary btn-play-sm" onClick={() => launchInstance(inst.id)} disabled={launching}>
                      {launching ? <Spinner size={13} /> : <Play size={14} fill="currentColor" />}{launching ? 'Запуск…' : 'Играть'}
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-play-sm" disabled><Download size={13} />Не установлена</button>
                  )}
                  {canMods && (
                    <a className="btn btn-ghost btn-play-sm inst-addmods" href={buildHash('/mods?instance=' + inst.id)} onClick={(e) => { e.preventDefault(); navigate('/mods?instance=' + inst.id); }}>
                      <Puzzle size={13} />Добавить моды
                    </a>
                  )}
                  <div className="inst-icon-actions">
                    <button type="button" className="icon-btn" title="Папка сборки" aria-label="Открыть папку сборки" onClick={() => openFolder(inst.id)}><FolderOpen size={15} /></button>
                    {inst.loader !== 'vanilla' && (
                      <button type="button" className="icon-btn" title="Папка mods" aria-label="Открыть папку mods" onClick={() => openModsFolder(inst.id)}><Puzzle size={15} /></button>
                    )}
                    <button type="button" className="icon-btn" title="Логи игры" aria-label="Открыть логи игры" onClick={() => openConsole(inst.id)}><Terminal size={15} /></button>
                    <button type="button" className="icon-btn" title="Переименовать" aria-label="Переименовать сборку" onClick={() => startRename(inst)}><Pencil size={15} /></button>
                    <button type="button" className="icon-btn inst-del" title="Удалить сборку" aria-label="Удалить сборку" onClick={() => askRemove(inst)}><Trash2 size={15} /></button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
