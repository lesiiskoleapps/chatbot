import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, fmtDate, phone0 } from '../api.js';
import ChatView from '../components/ChatView.jsx';
import CorrectModal from '../components/CorrectModal.jsx';
import { toast } from '../components/ui.jsx';

const FILTERS = [['', 'All'], ['needs', '🙋 Need staff'], ['paused', '⏸ Paused'], ['leads', '✅ Leads'], ['nolead', 'No lead yet']];
const nameOf = (c) => c.lead?.name || c.pushName || (c.phone ? phone0(c.phone) : c.channel === 'web' ? 'Web visitor' : 'Chat');

export default function Chats() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  const [channel, setChannel] = useState('');
  const filter = sp.get('filter') || '';

  const loadList = useCallback(() => {
    const p = new URLSearchParams({ filter, channel, q });
    api('/admin/contacts?' + p).then(setList).catch((e) => toast(e.message, 'err'));
  }, [filter, channel, q]);
  useEffect(() => { loadList(); const t = setInterval(loadList, 6000); return () => clearInterval(t); }, [loadList]);

  return (
    <div className={'chats-page' + (id ? ' has-detail' : '')}>
      <aside className="chat-list">
        <div className="chat-list-tools">
          <input placeholder="Search name / number / text" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">All channels</option><option value="whatsapp">WhatsApp</option><option value="web">Web chat</option>
          </select>
        </div>
        <div className="pills">{FILTERS.map(([k, l]) => <button key={k} className={'pill' + (filter === k ? ' active' : '')} onClick={() => setSp(k ? { filter: k } : {})}>{l}</button>)}</div>
        {list.map((c) => (
          <button key={c._id} className={'chat-item' + (c._id === id ? ' active' : '')} onClick={() => nav(`/admin/chats/${c._id}${filter ? '?filter=' + filter : ''}`)}>
            <div className="ci-avatar">{c.channel === 'web' ? '🌐' : '🟢'}</div>
            <div className="ci-main">
              <div className="ci-top"><b>{nameOf(c)}</b><small>{fmtDate(c.updatedAt)}</small></div>
              <div className="ci-bottom">
                <span className="ci-text">{c.lastText}</span>
                {c.needsHuman && <span className="chip bad">staff</span>}
                {c.paused && <span className="chip warn">paused</span>}
                {c.lead && <span className="chip good">lead</span>}
                {c.unread > 0 && <span className="badge">{c.unread}</span>}
              </div>
            </div>
          </button>
        ))}
        {!list.length && <div className="muted pad">No chats</div>}
      </aside>
      <section className="chat-detail">{id ? <ChatDetail id={id} onBack={() => nav('/admin/chats' + (filter ? '?filter=' + filter : ''))} onChange={loadList} /> : <div className="chat-empty big">Select a chat</div>}</section>
    </div>
  );
}

function ChatDetail({ id, onBack, onChange }) {
  const [data, setData] = useState(null);
  const [text, setText] = useState('');
  const [correct, setCorrect] = useState(null);
  const load = useCallback(() => api(`/admin/contacts/${id}`).then(setData).catch((e) => toast(e.message, 'err')), [id]);
  useEffect(() => { setData(null); load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  if (!data) return <div className="loading">Loading…</div>;
  const c = data.contact;

  const reply = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    try { await api(`/admin/contacts/${id}/reply`, { method: 'POST', body: { text } }); setText(''); load(); onChange(); }
    catch (err) { toast(err.message, 'err'); }
  };
  const pause = async (paused) => { await api(`/admin/contacts/${id}/pause`, { method: 'POST', body: { paused } }); load(); onChange(); };
  const done = async () => { await api(`/admin/contacts/${id}/done`, { method: 'POST' }); load(); onChange(); };
  const questionFor = (msg) => {
    const i = data.messages.findIndex((m) => m._id === msg._id);
    for (let j = i - 1; j >= 0; j--) if (data.messages[j].dir === 'in') return data.messages[j].text;
    return '';
  };

  return (
    <div className="detail-inner">
      <div className="wa-head">
        <button className="icon-btn back-btn" onClick={onBack}>←</button>
        <div className="wa-avatar">{c.channel === 'web' ? '🌐' : '🟢'}</div>
        <div className="grow">
          <div className="wa-name">{nameOf(c)}</div>
          <div className="wa-sub">
            {c.phone ? <a href={`tel:0${c.phone.slice(2)}`}>{phone0(c.phone)}</a> : c.channel} · step: {c.state}
            {c.lead && <> · lead: <b>{c.lead.name}</b> {phone0(c.lead.phone)}</>}
          </div>
        </div>
        <div className="head-actions">
          {c.needsHuman && <button className="btn small" onClick={done}>✓ Done</button>}
          {c.paused ? <button className="btn small primary" onClick={() => pause(false)}>▶ Resume bot</button> : <button className="btn small" onClick={() => pause(true)}>⏸ Pause bot</button>}
        </div>
      </div>
      <ChatView messages={data.messages} showMeta onWrong={setCorrect} />
      <form className="composer" onSubmit={reply}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={c.channel === 'whatsapp' ? 'Reply on WhatsApp as staff (bot pauses)' : 'Reply as staff'} />
        <button className="send-btn" disabled={!text.trim()}>➤</button>
      </form>
      {correct && <CorrectModal message={correct} question={questionFor(correct)} canSend={!c.test} onClose={() => setCorrect(null)} onSaved={load} />}
    </div>
  );
}
