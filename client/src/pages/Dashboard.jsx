import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Stat } from '../components/ui.jsx';

const WA = { connected: ['Connected', 'good'], qr: ['Scan QR', 'warn'], starting: ['Starting', 'warn'], reconnecting: ['Reconnecting', 'warn'], stopped: ['Not connected', 'bad'], logged_out: ['Logged out', 'bad'], replaced: ['Used elsewhere', 'bad'], worker_offline: ['Worker not running', 'bad'] };

export default function Dashboard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    const load = () => api('/admin/dashboard').then(setD).catch((e) => setErr(e.message));
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  if (err) return <div className="error">{err}</div>;
  if (!d) return <div className="loading">Loading…</div>;
  const wa = WA[d.wa.status] || [d.wa.status, 'muted'];
  const t = d.today;
  return (
    <div>
      <h1>Today</h1>
      <div className="stats">
        <Stat label="New chats" value={t.newChats} />
        <Stat label="Messages in" value={t.msgsIn} />
        <Stat label="Bot replies" value={t.botReplies} />
        <Stat label="New leads" value={t.leadCount} tone="good" />
        <Stat label="Duplicate numbers" value={t.duplicates} tone={t.duplicates ? 'warn' : ''} />
        <Stat label="Unanswered" value={t.unanswered} tone={t.unanswered ? 'bad' : ''} />
        <Stat label="Ignored (unrelated)" value={t.ignored} />
        <Stat label="AI tokens today" value={(d.usage.promptTokens + d.usage.completionTokens).toLocaleString()} sub={`${d.usage.calls} AI calls`} />
      </div>
      <div className="grid2">
        <div className="card">
          <h3>Status</h3>
          <div className="kv"><span>Bot</span><b className={d.botEnabled ? 'ok-t' : 'bad-t'}>{d.botEnabled ? 'ON' : 'OFF'}</b></div>
          <div className="kv"><span>WhatsApp</span><span className={'chip ' + wa[1]}>{wa[0]}</span>{d.wa.me && <small> {d.wa.me}</small>}</div>
          <div className="kv"><span>AI fallback</span><span>{d.ai.keySet ? (d.ai.enabled ? `On (${d.ai.model})` : 'Off') : 'No API key (0 tokens mode)'}</span></div>
          <div className="kv"><span>Trainers</span><span>{d.trainersActive} active</span></div>
          <div className="kv"><span>Trained answers</span><span>{d.kb} answers · {d.model.questions} example questions</span></div>
          <div className="kv"><span>Total leads</span><b>{d.totalLeads}</b></div>
        </div>
        <div className="card">
          <h3>To do</h3>
          <Link className="todo" to="/admin/training?tab=unanswered">❓ Unanswered questions <b>{d.unanswered}</b></Link>
          <Link className="todo" to="/admin/training?tab=review">🤖 AI answers to review <b>{d.pendingAI}</b></Link>
          <Link className="todo" to="/admin/trainers">🧑‍🏫 Questions waiting for trainers <b>{d.tasksWaiting}</b></Link>
          <Link className="todo" to="/admin/chats?filter=needs">🙋 Chats that need staff <b>{d.needsHuman}</b></Link>
          <Link className="todo" to="/admin/test">🧪 Test the bot in web chat →</Link>
          {d.wa.status !== 'connected' && <Link className="todo" to="/admin/whatsapp">📱 Connect WhatsApp →</Link>}
        </div>
      </div>
    </div>
  );
}
