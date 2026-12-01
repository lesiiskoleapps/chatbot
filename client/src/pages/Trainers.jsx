import { useEffect, useState, useCallback } from 'react';
import { api, fmtDate } from '../api.js';
import { Tabs, toast } from '../components/ui.jsx';

const STATUS = {
  new: ['Queued', 'warn'], sending: ['Sending…', 'warn'], processing: ['AI answering…', 'info'], waiting: ['Waiting for trainer', 'warn'], answered: ['Trainer answered', 'good'],
  ai: ['AI answered', 'info'], expired: ['No answer', 'bad'], cancelled: ['Cancelled', 'muted'],
};

export default function Trainers() {
  const [tab, setTab] = useState('tasks');
  return (
    <div>
      <h1>🧑‍🏫 Trainers</h1>
      <p className="muted small">
        A course question the script can't answer → sent to a trainer's WhatsApp. The trainer replies to that message →
        the answer goes to the customer and the bot learns it. No answer in time → AI answers (if on).
      </p>
      <Tabs value={tab} onChange={setTab} tabs={[['tasks', '📨 Questions'], ['people', '👥 Trainers & settings']]} />
      {tab === 'tasks' ? <Tasks /> : <People />}
    </div>
  );
}

function People() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [cfg, setCfg] = useState(null);
  const load = useCallback(() => api('/admin/trainers').then(setList).catch((e) => toast(e.message, 'err')), []);
  useEffect(() => { load(); api('/admin/settings').then((r) => setCfg(r.settings.trainers)); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    try { await api('/admin/trainers', { method: 'POST', body: form }); setForm({ name: '', phone: '' }); load(); toast('Trainer added'); }
    catch (err) { toast(err.message, 'err'); }
  };
  const upd = async (id, body) => { try { await api(`/admin/trainers/${id}`, { method: 'PUT', body }); load(); } catch (e) { toast(e.message, 'err'); } };
  const del = async (t) => { if (confirm(`Remove ${t.name}?`)) { await api(`/admin/trainers/${t._id}`, { method: 'DELETE' }); load(); } };
  const saveCfg = async () => { const r = await api('/admin/settings', { method: 'PUT', body: { trainers: cfg } }); setCfg(r.settings.trainers); toast('Saved'); };

  return (
    <div className="grid2">
      <div className="card">
        <h3>Trainers</h3>
        <form className="row gap wrap" onSubmit={add}>
          <input className="grow" placeholder="Name (e.g. Madhava sir)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="grow" placeholder="WhatsApp 07XXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <button className="btn primary">＋ Add</button>
        </form>
        <div className="trainer-list">
          {list.map((t) => (
            <div key={t._id} className={'trainer-row' + (t.active ? '' : ' off')}>
              <div className="grow">
                <b>{t.name}</b> <small className="muted">{t.phoneDisplay}</small>
                <div className="small muted">answered {t.answered} · waiting {t.waiting}{t.lastAssignedAt ? ` · last question ${fmtDate(t.lastAssignedAt)}` : ''}</div>
              </div>
              <label className="check small"><input type="checkbox" checked={t.active} onChange={(e) => upd(t._id, { active: e.target.checked })} /> Active</label>
              <button className="icon-btn" onClick={() => del(t)}>🗑</button>
            </div>
          ))}
          {!list.length && <p className="muted">No trainers yet. Without trainers the bot uses AI straight away.</p>}
        </div>
        <p className="small muted mt">The trainer's number must not be the bot number. Trainers just reply on WhatsApp – no login needed.</p>
      </div>
      {cfg && (
        <div className="card">
          <h3>How questions are sent</h3>
          <label className="check"><input type="checkbox" checked={cfg.enabled} onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })} /> Send unscripted course questions to trainers</label>
          <label className="lbl">Who gets a question</label>
          <select value={cfg.mode} onChange={(e) => setCfg({ ...cfg, mode: e.target.value })}>
            <option value="round_robin">One trainer at a time (takes turns)</option>
            <option value="all">All active trainers (first reply wins)</option>
          </select>
          <label className="lbl">Wait for a trainer (minutes)</label>
          <input type="number" min="0" max="1440" value={cfg.waitMinutes} onChange={(e) => setCfg({ ...cfg, waitMinutes: +e.target.value })} />
          <label className="check mt"><input type="checkbox" checked={cfg.aiAfterWait} onChange={(e) => setCfg({ ...cfg, aiAfterWait: e.target.checked })} /> No reply in time → AI answers the customer</label>
          <label className="check"><input type="checkbox" checked={cfg.notifyOnAi} onChange={(e) => setCfg({ ...cfg, notifyOnAi: e.target.checked })} /> Send the AI answer to the trainer (they can reply to correct it)</label>
          <label className="check"><input type="checkbox" checked={cfg.sendTests} onChange={(e) => setCfg({ ...cfg, sendTests: e.target.checked })} /> Also send questions from the Test chat (marked TEST)</label>
          <button className="btn primary mt" onClick={saveCfg}>Save</button>
        </div>
      )}
    </div>
  );
}

function Tasks() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('open');
  const [test, setTest] = useState(false);
  const load = useCallback(() => api(`/admin/tasks?status=${status}&test=${test ? 'all' : '0'}`).then(setRows).catch((e) => toast(e.message, 'err')), [status, test]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  const act = async (id, what, body) => { try { await api(`/admin/tasks/${id}/${what}`, { method: 'POST', body }); toast('Done'); load(); } catch (e) { toast(e.message, 'err'); } };
  return (
    <>
      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="open">Open (waiting)</option><option value="">All</option><option value="answered">Trainer answered</option>
          <option value="ai">AI answered</option><option value="expired">No answer</option>
        </select>
        <label className="check small"><input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} /> Include test chats</label>
      </div>
      <div className="kb-list">
        {rows.map((t) => <TaskRow key={t._id} t={t} act={act} />)}
        {!rows.length && <div className="muted pad">Nothing here 👍</div>}
      </div>
    </>
  );
}

function TaskRow({ t, act }) {
  const [answer, setAnswer] = useState('');
  const st = STATUS[t.status] || [t.status, 'muted'];
  const open = ['new', 'waiting', 'expired'].includes(t.status);
  const more = (t.updates || []).map((u) => u.text);
  return (
    <div className="kb-card">
      <div className="kb-head">
        <span className="chip muted">#{t.code}</span>
        <span className={'chip ' + st[1]}>{st[0]}</span>
        {t.test && <span className="chip muted">test</span>}
        <small className="muted grow">{t.customer} · {fmtDate(t.createdAt)}{t.trainers?.length ? ` · to ${t.trainers.map((x) => x.name).join(', ')}` : ''}</small>
      </div>
      <b>“{t.question}”</b>
      {more.length > 0 && <small className="muted">➕ {more.join(' · ')}</small>}
      {t.answer && <div className="kb-answer"><small className="muted">{t.answeredVia === 'ai' ? '🤖 AI' : `🧑‍🏫 ${t.answeredBy?.name || 'Admin'}`}{t.tokens ? ` · ${t.tokens} tok` : ''}</small><br />{t.answer}</div>}
      {t.note && <small className="muted">{t.note}</small>}
      {open && (
        <>
          <textarea rows={2} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Answer here as admin (sent to the customer + learned)…" />
          <div className="row gap wrap">
            <button className="btn small" onClick={() => act(t._id, 'resend')}>↻ Resend to trainer</button>
            <button className="btn small" onClick={() => act(t._id, 'ai')}>🤖 AI answer now</button>
            <button className="btn small" onClick={() => act(t._id, 'cancel')}>Cancel</button>
            <span className="grow" />
            <button className="btn small primary" disabled={!answer.trim()} onClick={() => act(t._id, 'answer', { answer })}>🧠 Send & train</button>
          </div>
        </>
      )}
    </div>
  );
}
