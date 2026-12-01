import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { auth } from '../api.js';

const LINKS = [
  ['/admin', '📊', 'Dashboard', true],
  ['/admin/test', '🧪', 'Test chat'],
  ['/admin/chats', '💬', 'Chats'],
  ['/admin/leads', '✅', 'Leads'],
  ['/admin/training', '🧠', 'Training'],
  ['/admin/trainers', '🧑‍🏫', 'Trainers'],
  ['/admin/script', '📜', 'Script'],
  ['/admin/whatsapp', '📱', 'WhatsApp'],
  ['/admin/reports', '📈', 'Reports'],
  ['/admin/settings', '⚙️', 'Settings'],
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  return (
    <div className="shell">
      <header className="topbar">
        <button className="icon-btn menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
        <div className="brand">ලේසි ඉස්කෝලේ <span>A/L Commerce Bot</span></div>
        <a className="topbar-link" href="/chat" target="_blank" rel="noreferrer">Web chat ↗</a>
      </header>
      <nav className={'sidebar' + (open ? ' open' : '')} onClick={() => setOpen(false)}>
        {LINKS.map(([to, ic, label, end]) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
            <span className="nav-ic">{ic}</span>{label}
          </NavLink>
        ))}
        <button className="nav-item logout" onClick={() => { auth.clear(); nav('/login'); }}><span className="nav-ic">🚪</span>Log out</button>
      </nav>
      {open && <div className="backdrop" onClick={() => setOpen(false)} />}
      <main className="content"><Outlet /></main>
    </div>
  );
}
