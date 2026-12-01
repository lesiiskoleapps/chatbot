import { useEffect, useState } from 'react';
import { api, sessionId, newSession } from '../api.js';
import ChatView from '../components/ChatView.jsx';
import CorrectModal from '../components/CorrectModal.jsx';
import { toast } from '../components/ui.jsx';

const KEY = 'alc_test_session';
const SAMPLES = ['Hi', '2nd shy', 'Econ, Bs, Dancing', 'ඔව්', 'Kamal Perera 0771234567', 'Full payment eka kiyada', 'ICT thiyenawada', 'sir la kawda', 'A/L exam eka 2027 da?', 'මේ අංකයම', 'who won the cricket match'];

export default function TestChat() {
  const [sid, setSid] = useState(() => sessionId(KEY));
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState('chat');
  const [asPhone, setAsPhone] = useState(() => localStorage.getItem('alc_test_phone') || '94770000000');
  const [correct, setCorrect] = useState(null);
  const [showMeta, setShowMeta] = useState(true);

  const load = () => api(`/test/chat/${sid}`).then((r) => { if (window.__alcBusy) return; setMessages(r.messages); if (r.state) setState(r.state); }).catch(() => {});
  useEffect(() => { load(); }, [sid]);
  // trainer / AI answers arrive later → refresh
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) load(); }, 5000); return () => clearInterval(t); }, [sid]);
  useEffect(() => { localStorage.setItem('alc_test_phone', asPhone); }, [asPhone]);

  const send = async (t = text) => {
    t = t.trim();
    if (!t || busy) return;
    setText('');
    setBusy(true);
    window.__alcBusy = true;
    const tmp = { id: 'tmp' + Date.now(), dir: 'in', by: 'customer', text: t, at: new Date() };
    setMessages((m) => [...m, tmp]);
    try {
      const r = await api('/test/chat', { method: 'POST', body: { sessionId: sid, text: t, asPhone } });
      const inMsg = { ...r.in, ignored: r.meta?.ignored, unanswered: r.meta?.unanswered, tokens: r.meta?.ignored ? r.meta?.tokens : 0 };
      const out = r.out ? [{ ...r.out, source: r.meta.source, kb: r.meta.kb, score: r.meta.score, tokens: r.meta.tokens }] : [];
      setMessages((m) => [...m.filter((x) => x.id !== tmp.id), inMsg, ...out]);
      setState(r.state);
    } catch (e) {
      toast(e.message, 'err');
      setMessages((m) => m.filter((x) => x.id !== tmp.id));
    } finally { setBusy(false); window.__alcBusy = false; }
  };

  const reset = async () => {
    await api('/test/reset', { method: 'POST', body: { sessionId: sid } }).catch(() => {});
    setSid(newSession(KEY));
    setMessages([]);
    setState('chat');
  };

  const questionFor = (msg) => {
    const i = messages.findIndex((m) => (m.id || m._id) === (msg.id || msg._id));
    for (let j = i - 1; j >= 0; j--) if (messages[j].dir === 'in') return messages[j].text;
    return '';
  };

  return (
    <div className="test-page">
      <div className="page-head">
        <h1>🧪 Test chat</h1>
        <div className="row gap">
          <label className="check small"><input type="checkbox" checked={showMeta} onChange={(e) => setShowMeta(e.target.checked)} /> Show how it answered</label>
          <button className="btn" onClick={reset}>↻ New chat</button>
        </div>
      </div>
      <p className="muted small">Chat like a customer. Same brain as WhatsApp, but test chats & test leads are kept separate. Press <b>✗ Wrong</b> under any bot reply to teach the correct answer. Unscripted questions go to trainers – their answer appears here.</p>
      <div className="phone-frame">
        <div className="wa-head">
          <div className="wa-avatar">🎓</div>
          <div><div className="wa-name">ලේසි ඉස්කෝලේ A/L Commerce</div><div className="wa-sub">{busy ? 'typing…' : `test · step: ${state}`}</div></div>
        </div>
        <ChatView messages={messages} showMeta={showMeta} onWrong={(m) => setCorrect(m)} typing={busy} emptyText="Say hi 👋 or tap a sample question below" />
        <div className="samples">{SAMPLES.map((s) => <button key={s} className="sample" onClick={() => send(s)}>{s}</button>)}</div>
        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" autoFocus />
          <button className="send-btn" disabled={busy || !text.trim()}>➤</button>
        </form>
      </div>
      <div className="card small-card">
        <label className="lbl">Pretend my WhatsApp number is (to test “මේ අංකයම” / duplicates)</label>
        <input value={asPhone} onChange={(e) => setAsPhone(e.target.value)} placeholder="94771234567" />
        <button className="btn danger-outline" onClick={async () => { const r = await api('/test/clear-all', { method: 'POST' }); toast(`Cleared ${r.removed} test chats`); reset(); }}>Delete ALL test chats & test leads</button>
      </div>
      {correct && <CorrectModal message={correct} question={questionFor(correct)} canSend={false} onClose={() => setCorrect(null)} onSaved={load} />}
    </div>
  );
}
