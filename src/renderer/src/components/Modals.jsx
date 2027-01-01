import React, { useEffect, useRef, useState } from 'react';
import { Users, Terminal, TriangleAlert, Square, Loader2 } from 'lucide-react';
import { useApp } from '../store.jsx';
import { Modal, Spinner } from './ui.jsx';
import AccountsManager from './AccountsManager.jsx';
import { loaderMeta } from '../utils.js';

function AccountsModal() {
  const { closeModal, openAccounts } = useApp();
  return (
    <Modal title="Аккаунты" subtitle="Офлайн-аккаунты для одиночной игры и локальных серверов" icon={<Users size={18} />} onClose={closeModal}
      footer={<><span className="muted" style={{ fontSize: 12, marginRight: 'auto' }}>Выбранный аккаунт используется при запуске игры</span><button type="button" className="btn btn-primary" onClick={closeModal}>Готово</button></>}>
      <AccountsManager />
    </Modal>
  );
}

function ConfirmModal({ title, message, confirmLabel, cancelLabel, danger, onConfirm }) {
  const { closeModal } = useApp();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { if (typeof onConfirm === 'function') await onConfirm(); }
    finally { setBusy(false); closeModal(); }
  };
  return (
    <Modal title={title || 'Подтвердите действие'} icon={<TriangleAlert size={18} style={{ color: danger ? '#fca5a5' : undefined }} />} onClose={busy ? () => {} : closeModal} narrow
      footer={<>
        <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={busy}>{cancelLabel || 'Отмена'}</button>
        <button type="button" className={'btn ' + (danger ? 'btn-danger' : 'btn-primary')} onClick={run} disabled={busy}>
          {busy ? <Spinner size={14} /> : null}{confirmLabel || 'Подтвердить'}
        </button>
      </>}>
      <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6 }}>{message}</p>
    </Modal>
  );
}

function ConsoleModal({ instanceId }) {
  const { state, logs, ensureLogs, killGame, closeModal, launchInstance, launchingId } = useApp();
  const lines = logs[instanceId] || [];
  const termRef = useRef(null);
  const inst = ((state && state.instances) || []).find((i) => i.id === instanceId) || null;
  const running = !!(state && state.running && state.running.instanceId === instanceId);
  const launching = launchingId === instanceId;

  useEffect(() => { ensureLogs(instanceId); }, [instanceId, ensureLogs]);
  useEffect(() => {
    const el = termRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length, running]);

  const lineClass = (line) => {
    if (/\/ERROR|\/FATAL|Exception|Error:/i.test(line)) return 'term-line err';
    if (/\/WARN/i.test(line)) return 'term-line warn';
    if (/INFO/.test(line)) return 'term-line';
    return 'term-line dim';
  };

  const lm = inst ? loaderMeta(inst.loader) : null;
  return (
    <Modal wide title={inst ? inst.name : 'Логи игры'}
      subtitle={inst ? 'Minecraft ' + inst.mcVersion + (inst.loader !== 'vanilla' ? ' · ' + lm.label + ' ' + (inst.loaderVersion || '') : ' · Vanilla') : 'Консоль игры'}
      icon={<Terminal size={18} />} onClose={closeModal}
      footer={<>
        <span className={'console-status ' + (running ? 'running' : 'stopped')} style={{ marginRight: 'auto' }}>
          {running ? <span className="pulse-dot" /> : <span className="status-dot" style={{ background: 'var(--dim)', boxShadow: 'none' }} />}
          {running ? 'Игра запущена' : 'Игра не запущена'}
        </span>
        {running ? (
          <button type="button" className="btn btn-danger" onClick={() => killGame()}><Square size={14} fill="currentColor" />Остановить игру</button>
        ) : inst && inst.installed && !inst.installing ? (
          <button type="button" className="btn btn-primary" onClick={() => launchInstance(instanceId)} disabled={launching}>
            {launching ? <Spinner size={14} /> : null}{launching ? 'Запуск…' : 'Запустить игру'}
          </button>
        ) : null}
        <button type="button" className="btn btn-ghost" onClick={closeModal}>Закрыть</button>
      </>}>
      <div className="console-meta">
        <span>Вывод игры в реальном времени</span>
        <span className="dim">·</span>
        <span className="mono">{lines.length} строк</span>
      </div>
      <div className="terminal" ref={termRef} aria-label="Вывод игры">
        {lines.length === 0 ? (
          <div className="term-empty">Логи появятся после запуска игры…</div>
        ) : lines.map((line, i) => <div key={i} className={lineClass(String(line))}>{line}</div>)}
      </div>
    </Modal>
  );
}

export default function ModalHost() {
  const { modal } = useApp();
  if (!modal) return null;
  if (modal.type === 'accounts') return <AccountsModal />;
  if (modal.type === 'console') return <ConsoleModal instanceId={modal.instanceId} />;
  if (modal.type === 'confirm') return <ConfirmModal {...modal} />;
  return null;
}
