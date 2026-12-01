import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, auth } from '../api.js';

export default function Login() {
  const [username, setU] = useState('admin');
  const [password, setP] = useState('');
  const [err, setErr] = useState('');
  const nav = useNavigate();
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const r = await api('/auth/login', { method: 'POST', body: { username, password } });
      auth.set(r.token);
      nav('/admin');
    } catch (e2) { setErr(e2.message); }
  };
  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="login-logo">🎓</div>
        <h2>ලේසි ඉස්කෝලේ</h2>
        <p className="muted">A/L Commerce Bot – Admin</p>
        <input placeholder="Username" value={username} onChange={(e) => setU(e.target.value)} autoComplete="username" />
        <input placeholder="Password" type="password" value={password} onChange={(e) => setP(e.target.value)} autoComplete="current-password" autoFocus />
        {err && <div className="error">{err}</div>}
        <button className="btn primary full">Log in</button>
        <a className="muted small" href="/chat">Open customer web chat →</a>
      </form>
    </div>
  );
}
