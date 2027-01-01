import React, { useState } from 'react';
import { CheckCircle2, Trash2, UserPlus, Info, ShieldCheck } from 'lucide-react';
import { useApp } from '../store.jsx';
import { Avatar, Spinner } from './ui.jsx';

const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

export default function AccountsManager() {
  const { state, addAccount, selectAccount, removeAccount } = useApp();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const accounts = (state && state.accounts) || [];
  const selectedId = state && state.selectedAccountId;

  const submit = async (e) => {
    e.preventDefault();
    const v = name.trim();
    if (!v) { setError('Введите никнейм'); return; }
    if (!NICK_RE.test(v)) { setError('Никнейм: 3–16 символов, латиница, цифры и _'); return; }
    setAdding(true);
    setError('');
    const res = await addAccount(v);
    setAdding(false);
    if (res && res.ok) setName('');
    else setError((res && res.error) || 'Не удалось добавить аккаунт');
  };

  const remove = async (acc) => {
    setRemovingId(acc.id);
    await removeAccount(acc.id);
    setRemovingId(null);
  };

  return (
    <>
      {accounts.length ? (
        <div className="acc-list">
          {accounts.map((acc) => {
            const selected = acc.id === selectedId;
            return (
              <div key={acc.id} role="button" tabIndex={0}
                className={'acc-row' + (selected ? ' selected' : '')}
                onClick={() => { if (!selected) selectAccount(acc.id); }}
                onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !selected) { e.preventDefault(); selectAccount(acc.id); } }}>
                <Avatar name={acc.name} size={34} />
                <div className="acc-row-info">
                  <div className="acc-row-name">{acc.name}</div>
                  <div className="acc-row-sub">Офлайн-аккаунт{selected ? ' · выбран' : ''}</div>
                </div>
                {selected && <span className="acc-check" title="Выбран"><CheckCircle2 size={18} /></span>}
                <button type="button" className="icon-btn danger" title="Удалить аккаунт" aria-label={'Удалить аккаунт ' + acc.name}
                  disabled={removingId === acc.id}
                  onClick={(e) => { e.stopPropagation(); remove(acc); }}>
                  {removingId === acc.id ? <Spinner size={13} /> : <Trash2 size={15} />}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="acc-empty">Аккаунтов пока нет — добавьте первый, чтобы играть.</div>
      )}
      <form className="acc-add" onSubmit={submit} noValidate>
        <div className="field" style={{ flex: 1 }}>
          <input type="text" value={name} maxLength={16} placeholder="Никнейм (3–16 символов)"
            aria-label="Никнейм нового аккаунта" aria-invalid={!!error}
            onChange={(e) => { setName(e.target.value); if (error) setError(''); }} disabled={adding} />
          {error && <div className="field-error"><Info size={12} />{error}</div>}
        </div>
        <button type="submit" className="btn btn-primary" disabled={adding}>
          {adding ? <Spinner size={14} /> : <UserPlus size={15} />}Добавить
        </button>
      </form>
      <div className="acc-note">
        <ShieldCheck size={14} />
        <span>Аккаунт офлайн: подходит для одиночной игры и локальных серверов. Пароль не требуется, данные хранятся только на этом компьютере.</span>
      </div>
    </>
  );
}
