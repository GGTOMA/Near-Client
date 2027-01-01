import React from 'react';
import { Info, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { useApp } from '../store.jsx';

const ICONS = { info: Info, success: CheckCircle2, error: AlertTriangle };

export default function Toasts() {
  const { toasts, closeToast } = useApp();
  if (!toasts.length) return null;
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => {
        const Icon = ICONS[t.level] || Info;
        return (
          <div key={t.id} className={'toast ' + (t.level || 'info')} role="status">
            <Icon size={16} />
            <div className="toast-msg">{t.message}</div>
            <button type="button" className="toast-x" aria-label="Закрыть уведомление" onClick={() => closeToast(t.id)}><X size={13} /></button>
          </div>
        );
      })}
    </div>
  );
}
