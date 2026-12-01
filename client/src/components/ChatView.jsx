import { useEffect, useRef } from 'react';
import { waFormat, fmtTime } from '../api.js';
import { SOURCE_LABEL } from './ui.jsx';

/** WhatsApp-like message list. showMeta = show how each reply was made; onWrong(msg) = "✗ Wrong" button on bot replies. */
export default function ChatView({ messages, showMeta = false, onWrong, emptyText, typing }) {
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages.length, typing]);
  return (
    <div className="chat-scroll">
      {!messages.length && <div className="chat-empty">{emptyText || 'No messages yet'}</div>}
      {messages.map((m) => {
        const mine = m.dir === 'in';
        const src = SOURCE_LABEL[m.source];
        return (
          <div key={m.id || m._id} className={'bubble-row ' + (mine ? 'right' : 'left')}>
            <div className={'bubble ' + (mine ? 'me' : m.by === 'admin' || m.by === 'trainer' ? 'staff' : 'bot') + (m.wrong ? ' wrong' : '')}>
              {m.by === 'admin' && <div className="bubble-by">👤 Staff</div>}
              {m.by === 'trainer' && <div className="bubble-by">🧑‍🏫 Trainer</div>}
              <div className="bubble-text" dangerouslySetInnerHTML={{ __html: waFormat(m.text || (m.kind ? `[${m.kind}]` : '')) }} />
              <div className="bubble-foot">
                {showMeta && !mine && src && (m.by === 'bot' || m.by === 'trainer') && <span className={'chip ' + src[1]}>{src[0]}{m.source === 'kb' && m.score ? ` ${Math.round(m.score * 100)}%` : ''}{m.tokens ? ` · ${m.tokens} tok` : ''}</span>}
                {showMeta && mine && m.ignored && <span className="chip muted">Ignored – not related{m.tokens ? ` · ${m.tokens} tok` : ''}</span>}
                {showMeta && mine && m.unanswered && <span className="chip bad">Unanswered</span>}
                {m.wrong && <span className="chip bad">Corrected</span>}
                <span className="bubble-time">{fmtTime(m.at || m.createdAt)}</span>
              </div>
              {onWrong && !mine && m.by === 'bot' && (
                <button className="wrong-btn" onClick={() => onWrong(m)} title="This answer is wrong – teach the right one">✗ Wrong</button>
              )}
            </div>
          </div>
        );
      })}
      {typing && <div className="bubble-row left"><div className="bubble bot typing"><span /><span /><span /></div></div>}
      <div ref={end} />
    </div>
  );
}
