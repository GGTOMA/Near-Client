import React, { useEffect, useState } from 'react';
import { X, AlertTriangle, Download, Rocket, Coffee, Terminal, Puzzle } from 'lucide-react';
import { useApp } from '../store.jsx';
import { Progress, Spinner } from './ui.jsx';
import { formatBytes, taskPercent } from '../utils.js';

const KIND_ICON = { install: Download, launch: Rocket, java: Coffee, mods: Puzzle };

export default function TasksDock() {
  const { state, cancelTask, openConsole } = useApp();
  const [dismissed, setDismissed] = useState(() => new Set());
  const tasks = (state && state.tasks) || [];
  const visible = tasks.filter((t) => (t.status === 'running' || t.status === 'error') && !dismissed.has(t.id));
  const running = visible.filter((t) => t.status === 'running').slice(0, 3);
  const errors = visible.filter((t) => t.status === 'error').slice(0, 2);
  const shown = [...running, ...errors].slice(0, 4);

  useEffect(() => {
    if (!dismissed.size) return;
    const ids = new Set(tasks.map((t) => t.id));
    let changed = false;
    for (const id of dismissed) if (!ids.has(id)) { dismissed.delete(id); changed = true; }
    if (changed) setDismissed(new Set(dismissed));
  }, [tasks, dismissed]);

  if (!shown.length) return null;
  const dismiss = (id) => setDismissed((prev) => new Set(prev).add(id));
  const openLogs = (id) => { if (id) openConsole(id); };

  return (
    <div className="tasks-dock" aria-live="polite">
      {shown.map((t) => {
        const pct = taskPercent(t);
        const isErr = t.status === 'error';
        const Icon = isErr ? AlertTriangle : (KIND_ICON[t.kind] || Download);
        const sub = t.subtitle || (t.stage !== 'Готово' ? t.stage : '');
        const bytes = t.progress && t.progress.totalBytes ? formatBytes(t.progress.bytes || 0) + ' / ' + formatBytes(t.progress.totalBytes) : '';
        return (
          <div key={t.id} className="task-card" style={isErr ? { borderColor: 'rgba(248,113,113,.3)' } : undefined}>
            <div className="task-head">
              <div className={'task-icon ' + (isErr ? 'error' : t.kind)}>{isErr ? <Icon size={15} /> : <Icon size={15} />}</div>
              <div className="task-text">
                <div className="task-title">{t.title}</div>
                {sub && <div className="task-sub">{sub}</div>}
              </div>
              {isErr ? (
                <button type="button" className="task-close" aria-label="Скрыть" title="Скрыть" onClick={() => dismiss(t.id)}><X size={14} /></button>
              ) : (
                <button type="button" className="task-close" aria-label="Отменить загрузку" title="Отменить" onClick={() => cancelTask(t.id)}><X size={14} /></button>
              )}
            </div>
            {isErr ? (
              <div className="task-err">{t.error || 'Не удалось выполнить задачу'}</div>
            ) : (
              <>
                <div className="task-bar-row">
                  {t.kind === 'launch' && pct == null ? <Spinner size={13} accent /> : null}
                  <Progress value={pct} />
                  {pct != null && <span className="task-pct">{pct}%</span>}
                </div>
                <div className="task-meta">
                  <span className="truncate">{t.stage || 'Выполняется…'}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {bytes && <span className="mono">{bytes}</span>}
                    {t.kind === 'launch' && t.instanceId && (
                      <button type="button" className="icon-btn" style={{ width: 22, height: 22, color: 'var(--muted)' }} title="Логи" aria-label="Логи" onClick={() => openLogs(t.instanceId)}><Terminal size={13} /></button>
                    )}
                  </span>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
