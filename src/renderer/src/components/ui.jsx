import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  BrandMark, Wordmark, LoaderLogo, SourceLogo,
  LOADER_COLORS, LOADER_LABELS, SOURCE_COLORS, SOURCE_LABELS, normalizeLoader, normalizeSource
} from './brand.jsx';
import { rgba, initials } from '../utils.js';

// Логотип приложения — фирменный знак «куб NL» из ./brand.jsx.
export function Logo({ size = 28, ...rest }) {
  return <BrandMark size={size} {...rest} />;
}
export { BrandMark, Wordmark, LoaderLogo, SourceLogo, LOADER_COLORS, LOADER_LABELS, SOURCE_COLORS, SOURCE_LABELS };

export function Avatar({ name, size = 34 }) {
  const text = String(name || '?');
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.4)) }} aria-hidden="true">{initials(text)}</span>
  );
}

export function Pill({ children, color = '#ff7a45', tone, className = '', style }) {
  const c = color || '#ff7a45';
  return (
    <span className={'pill' + (tone ? ' pill-' + tone : '') + (className ? ' ' + className : '')}
      style={{ color: c, background: rgba(c, 0.11), borderColor: rgba(c, 0.26), ...style }}>
      {children}
    </span>
  );
}

// Эмблема загрузчика: узнаваемый знак + название (цвета — из фирменного набора).
export function LoaderBadge({ loader = 'vanilla', version = '', showLabel = true, size = 14, className = '' }) {
  const key = normalizeLoader(loader);
  const color = LOADER_COLORS[key] || LOADER_COLORS.vanilla;
  const label = LOADER_LABELS[key] || LOADER_LABELS.vanilla;
  return (
    <span className={'loader-badge' + (className ? ' ' + className : '')}
      style={{ background: rgba(color, 0.1), borderColor: rgba(color, 0.26), color }}
      title={label + (version ? ' ' + version : '')}>
      <LoaderLogo loader={key} size={size} />
      {showLabel && <span>{label}</span>}
      {version ? <span className="lb-ver">{version}</span> : null}
    </span>
  );
}

export function SourceBadge({ source = 'modrinth', showLabel = true, size = 13, className = '' }) {
  const key = normalizeSource(source);
  const color = SOURCE_COLORS[key] || SOURCE_COLORS.modrinth;
  return (
    <span className={'source-badge' + (className ? ' ' + className : '')}
      style={{ background: rgba(color, 0.1), borderColor: rgba(color, 0.26), color }}
      title={SOURCE_LABELS[key]}>
      <SourceLogo source={key} size={size} />
      {showLabel && <span>{SOURCE_LABELS[key]}</span>}
    </span>
  );
}

export function Spinner({ size = 16, accent = false, className = '' }) {
  return <span className={'spinner ' + (accent ? 'accent ' : '') + className} style={{ width: size, height: size }} aria-hidden="true" />;
}

export function Progress({ value, className = '' }) {
  const indeterminate = value == null;
  return (
    <div className={'progress ' + (indeterminate ? 'indeterminate ' : '') + className} role="progressbar"
      aria-valuenow={indeterminate ? undefined : value} aria-valuemin="0" aria-valuemax="100">
      <div className="progress-fill" style={indeterminate ? undefined : { width: Math.max(0, Math.min(100, value)) + '%' }} />
    </div>
  );
}

export function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={!!checked} aria-label={label} disabled={disabled}
      className={'switch ' + (checked ? 'on' : '')} onClick={() => onChange && onChange(!checked)} />
  );
}

export function IconTile({ children, color = '#ff7a45', className = '' }) {
  return (
    <span className={'icon-tile' + (className ? ' ' + className : '')}
      style={{ color, background: rgba(color, 0.1), borderColor: rgba(color, 0.22) }}>
      {children}
    </span>
  );
}

export function EmptyState({ icon, title, text, action, className = '' }) {
  return (
    <div className={'empty-card empty-art' + (className ? ' ' + className : '')}>
      {icon && <div className="empty-icon">{icon}</div>}
      {title && <div className="empty-title">{title}</div>}
      {text && <div className="empty-text">{text}</div>}
      {action}
    </div>
  );
}

export function Modal({ title, subtitle, icon, children, footer, onClose, narrow, wide, className = '' }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && onClose) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div className={'modal' + (narrow ? ' narrow' : '') + (wide ? ' wide' : '') + (className ? ' ' + className : '')}
        role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="modal-head">
          {icon && <span className="modal-icon">{icon}</span>}
          <div className="modal-head-text">
            <div className="modal-title">{title}</div>
            {subtitle && <div className="modal-sub">{subtitle}</div>}
          </div>
          {onClose && <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Закрыть"><X size={17} /></button>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Card({ icon, title, desc, children, right, className = '' }) {
  return (
    <section className={'card' + (className ? ' ' + className : '')}>
      {(title || desc) && (
        <div className="card-head">
          {icon && <IconTile>{icon}</IconTile>}
          <div className="card-head-text">
            <div className="card-title">{title}</div>
            {desc && <div className="card-desc">{desc}</div>}
          </div>
          {right}
        </div>
      )}
      <div className="card-body">{children}</div>
    </section>
  );
}
