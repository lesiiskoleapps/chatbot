import { useEffect, useRef, useState } from 'react';
import { api, sessionId } from '../api.js';
import ChatView from '../components/ChatView.jsx';

const KEY = 'alc_web_session';
const WELCOME = { id: 'welcome', dir: 'out', by: 'bot', text: 'ආයුබෝවන්! 👋 ලේසි ඉස්කෝලේ *A/L Commerce* පාඨමාලාව ගැන ඕනෑම ප්‍රශ්නයක් අහන්න.', at: null };

export default function PublicChat() {
  const sid = useRef(sessionId(KEY)).current;
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  const last = useRef(null);

  useEffect(() => {
    api('/public/config').then((c) => setClosed(!c.enabled)).catch(() => {});
    const load = async () => {
      try {
        const r = await api(`/public/chat/${sid}` + (last.current ? `?after=${encodeURIComponent(last.current)}` : ''));
        if (r.messages.length) {
          last.current = r.messages.at(-1).at;
          setMessages((m) => { const ids = new Set(m.map((x) => x.id)); return [...m, ...r.messages.filter((x) => !ids.has(x.id))]; });
        }
      } catch { /* offline */ }
    };
    load();
    const t = setInterval(load, 5000);   // staff replies from the admin panel appear here
    return () => clearInterval(t);
  }, [sid]);

  const send = async (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setText('');
    setBusy(true);
    const tmp = { id: 'tmp' + Date.now(), dir: 'in', by: 'customer', text: t, at: new Date() };
    setMessages((m) => [...m, tmp]);
    try {
      const r = await api('/public/chat', { method: 'POST', body: { sessionId: sid, text: t } });
      last.current = (r.out || r.in).at;
      setMessages((m) => [...m.filter((x) => x.id !== tmp.id), r.in, ...(r.out ? [r.out] : [])]);
    } catch (err) {
      setMessages((m) => [...m, { id: 'err' + Date.now(), dir: 'out', by: 'bot', text: '⚠️ ' + err.message }]);
    } finally { setBusy(false); }
  };

  return (
    <div className="public-chat">
      <div className="phone-frame full">
        <div className="wa-head">
          <div className="wa-avatar">🎓</div>
          <div><div className="wa-name">ලේසි ඉස්කෝලේ A/L Commerce</div><div className="wa-sub">{busy ? 'typing…' : 'online'}</div></div>
        </div>
        <ChatView messages={[WELCOME, ...messages]} typing={busy} />
        {closed ? <div className="composer closed">Chat is closed right now</div> : (
          <form className="composer" onSubmit={send}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="ඔබේ ප්‍රශ්නය මෙතන ලියන්න…" />
            <button className="send-btn" disabled={busy || !text.trim()}>➤</button>
          </form>
        )}
      </div>
    </div>
  );
}
