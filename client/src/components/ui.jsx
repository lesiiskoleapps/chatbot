import { useEffect, useState } from 'react';

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose}>✕</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

let toastFn = null;
export function toast(msg, type = 'ok') { toastFn?.(msg, type); }
export function Toaster() {
  const [t, setT] = useState(null);
  useEffect(() => { toastFn = (msg, type) => { setT({ msg, type }); setTimeout(() => setT(null), 3000); }; }, []);
  return t ? <div className={'toast ' + t.type}>{t.msg}</div> : null;
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map(([k, label]) => (
        <button key={k} className={'tab' + (value === k ? ' active' : '')} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className={'stat ' + (tone || '')}>
      <div className="stat-v">{value ?? '–'}</div>
      <div className="stat-l">{label}</div>
      {sub && <div className="stat-s">{sub}</div>}
    </div>
  );
}

export const SOURCE_LABEL = {
  kb: ['Trained answer', 'good'],
  ai: ['AI answer', 'warn'],
  flow: ['Script step', 'info'],
  manual: ['Staff', 'info'],
  trainer: ['Trainer', 'good'],
  none: ['No answer', 'bad'],
};
