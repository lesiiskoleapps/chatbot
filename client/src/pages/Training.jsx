import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, download, fmtDate, phone0, waFormat } from '../api.js';
import { Tabs, Modal, toast } from '../components/ui.jsx';

export default function Training() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'answers';
  const [model, setModel] = useState(null);
  const train = async () => { const m = await api('/admin/train', { method: 'POST' }); setModel(m); toast(`🧠 Trained: ${m.entries} answers, ${m.questions} examples`); };
  return (
    <div>
      <div className="page-head">
        <h1>🧠 Training</h1>
        <div className="row gap">
          <button className="btn primary" onClick={train}>🧠 Train now</button>
        </div>
      </div>
      <p className="muted small">The bot answers from these trained answers first (0 AI tokens). Every correction you save is learned immediately. {model && `Model: ${model.entries} answers · ${model.questions} example questions.`}</p>
      <Tabs value={tab} onChange={(t) => setSp({ tab: t })} tabs={[['answers', '📚 Answers'], ['unanswered', '❓ Unanswered'], ['review', '🤖 AI to review'], ['ignored', '🚫 Ignored'], ['test', '🔎 Test a question']]} />
      {tab === 'answers' && <Answers />}
      {tab === 'unanswered' && <Unanswered type="unanswered" />}
      {tab === 'ignored' && <Unanswered type="ignored" />}
      {tab === 'review' && <Answers status="pending" review />}
      {tab === 'test' && <TestMatch />}
    </div>
  );
}

function EntryForm({ entry, onClose, onSaved }) {
  const [questions, setQ] = useState((entry?.questions || []).join('\n'));
  const [answer, setA] = useState(entry?.answer || '');
  const [tag, setTag] = useState(entry?.tag || '');
  const save = async () => {
    try {
      const body = { questions: questions.split('\n'), answer, tag };
      if (entry?._id) await api(`/admin/knowledge/${entry._id}`, { method: 'PUT', body: { ...body, status: entry.status === 'pending' ? 'active' : entry.status } });
      else await api('/admin/knowledge', { method: 'POST', body });
      toast('🧠 Saved & trained');
      onSaved(); onClose();
    } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <Modal title={entry?._id ? 'Edit answer' : 'Teach a new answer'} onClose={onClose} wide>
      <label className="lbl">Questions customers ask <small>(one per line – Sinhala, Singlish, English… more examples = smarter bot)</small></label>
      <textarea rows={6} value={questions} onChange={(e) => setQ(e.target.value)} placeholder={'ගාස්තුව කීයද\nfee kiyada\nhow much'} />
      <label className="lbl">Answer <small>(*bold*, {'{{price3}} {{price1}} {{price2}} {{postage}} {{offerLimit}}'})</small></label>
      <textarea rows={8} value={answer} onChange={(e) => setA(e.target.value)} />
      <label className="lbl">Tag (optional)</label>
      <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="price, times, teachers…" />
      <div className="modal-actions"><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!answer.trim() || !questions.trim()}>🧠 Save & train</button></div>
    </Modal>
  );
}

function Answers({ status = '', review = false }) {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [source, setSource] = useState('');
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => {
    const p = new URLSearchParams({ q, source, status });
    api('/admin/knowledge?' + p).then((r) => setRows(review ? r : r.filter((x) => x.status !== 'pending'))).catch((e) => toast(e.message, 'err'));
  }, [q, source, status, review]);
  useEffect(() => { load(); }, [load]);
  const act = async (fn) => { try { await fn(); load(); } catch (e) { toast(e.message, 'err'); } };

  const importFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const items = JSON.parse(await file.text());
      const r = await api('/admin/knowledge/import', { method: 'POST', body: { items } });
      toast(`Imported ${r.added} answers`); load();
    } catch (err) { toast(err.message, 'err'); }
    e.target.value = '';
  };

  return (
    <>
      {!review && (
        <div className="filters">
          <input placeholder="Search questions / answers" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={source} onChange={(e) => setSource(e.target.value)}><option value="">All sources</option><option value="script">From script</option><option value="trained">Trained by admin</option><option value="ai">AI</option></select>
          <button className="btn primary" onClick={() => setEdit({})}>＋ Teach new answer</button>
          <button className="btn" onClick={() => download('/admin/knowledge/export', 'alc-knowledge.json')}>⬇ Export</button>
          <label className="btn">⬆ Import<input type="file" accept=".json" hidden onChange={importFile} /></label>
        </div>
      )}
      {review && <p className="muted small">The AI wrote these answers for questions the trained answers didn't cover. They are already re-used (0 tokens) for the same question. Approve the good ones, fix or delete the rest.</p>}
      <div className="kb-list">
        {rows.map((e) => (
          <div key={e._id} className={'kb-card' + (e.status === 'disabled' ? ' off' : '')}>
            <div className="kb-head">
              <span className={'chip ' + (e.source === 'script' ? 'info' : e.source === 'ai' ? 'warn' : 'good')}>{e.source === 'script' ? 'Script' : e.source === 'ai' ? 'AI' : 'Trained'}</span>
              {e.tag && <span className="chip muted">{e.tag}</span>}
              {e.status !== 'active' && <span className="chip bad">{e.status}</span>}
              <small className="muted grow">used {e.hits}×</small>
              {review && <button className="btn small primary" onClick={() => act(() => api(`/admin/knowledge/${e._id}/approve`, { method: 'POST' }))}>✓ Approve</button>}
              <button className="btn small" onClick={() => setEdit(e)}>✎ Edit</button>
              {!review && <button className="btn small" onClick={() => act(() => api(`/admin/knowledge/${e._id}`, { method: 'PUT', body: { status: e.status === 'disabled' ? 'active' : 'disabled' } }))}>{e.status === 'disabled' ? 'Enable' : 'Disable'}</button>}
              <button className="icon-btn" onClick={() => confirm('Delete this answer?') && act(() => api(`/admin/knowledge/${e._id}`, { method: 'DELETE' }))}>🗑</button>
            </div>
            <div className="kb-qs">{e.questions.slice(0, 12).map((x, i) => <span key={i} className="q-chip">{x}</span>)}{e.questions.length > 12 && <span className="muted small">+{e.questions.length - 12}</span>}</div>
            <div className="kb-answer" dangerouslySetInnerHTML={{ __html: waFormat(e.answer) }} />
          </div>
        ))}
        {!rows.length && <div className="muted pad">{review ? 'Nothing to review 👍' : 'No answers'}</div>}
      </div>
      {edit && <EntryForm entry={edit._id ? edit : null} onClose={() => setEdit(null)} onSaved={load} />}
    </>
  );
}

function Unanswered({ type }) {
  const [rows, setRows] = useState([]);
  const load = useCallback(() => api(`/admin/unanswered?type=${type}&test=all`).then(setRows).catch((e) => toast(e.message, 'err')), [type]);
  useEffect(() => { load(); }, [load]);
  return (
    <>
      <p className="muted small">{type === 'ignored'
        ? 'Messages the bot thought were NOT about the course, so it did not reply. If one was about the course, teach the answer.'
        : 'Questions about the course that the bot could not answer. Write the answer once – the bot learns it and can send it to the customer.'}</p>
      <div className="kb-list">
        {rows.map((m) => <UnansweredRow key={m._id} m={m} onDone={load} />)}
        {!rows.length && <div className="muted pad">Nothing here 👍</div>}
      </div>
    </>
  );
}

function UnansweredRow({ m, onDone }) {
  const [answer, setAnswer] = useState('');
  const [send, setSend] = useState(!m.test);
  const save = async () => {
    try { await api(`/admin/unanswered/${m._id}/answer`, { method: 'POST', body: { answer, sendToCustomer: send } }); toast('🧠 Learned' + (send ? ' & sent' : '')); onDone(); }
    catch (e) { toast(e.message, 'err'); }
  };
  const c = m.contact || {};
  return (
    <div className="kb-card">
      <div className="kb-head">
        <b className="grow">“{m.text}”</b>
        <small className="muted">{c.channel === 'whatsapp' ? '🟢 ' + phone0(c.phone) : c.channel === 'web' ? '🌐 web' : '🧪 test'} · {fmtDate(m.createdAt)}</small>
      </div>
      <textarea rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type the correct answer…" />
      <div className="row gap wrap">
        {!m.test && <label className="check small"><input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} /> Send to customer</label>}
        <span className="grow" />
        <button className="btn small" onClick={async () => { await api(`/admin/unanswered/${m._id}/dismiss`, { method: 'POST' }); onDone(); }}>Dismiss</button>
        <button className="btn small" onClick={async () => { try { const r = await api(`/admin/unanswered/${m._id}/trainer`, { method: 'POST' }); toast(`🧑‍🏫 Sent to trainer (#${r.code})`); } catch (e) { toast(e.message, 'err'); } }}>🧑‍🏫 Send to trainer</button>
        <button className="btn small primary" disabled={!answer.trim()} onClick={save}>🧠 Save & train</button>
      </div>
    </div>
  );
}

function TestMatch() {
  const [text, setText] = useState('');
  const [r, setR] = useState(null);
  const run = async (e) => { e.preventDefault(); setR(await api('/admin/knowledge/test', { method: 'POST', body: { text } })); };
  return (
    <div className="card">
      <form className="row gap" onSubmit={run}>
        <input className="grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a customer question…" />
        <button className="btn primary">Check</button>
      </form>
      {r && (
        <div className="mt">
          <h4>{r.wouldAnswer ? '✅ Bot answers (0 tokens):' : `❌ No trained answer above ${Math.round(r.directScore * 100)}% – AI fallback or “hold” message`}</h4>
          {r.wouldAnswer && <div className="kb-answer" dangerouslySetInnerHTML={{ __html: waFormat(r.wouldAnswer) }} />}
          <h4>Closest trained questions</h4>
          {r.top.map((t) => (
            <div key={t.id} className="match-row">
              <div className="bar"><div style={{ width: `${Math.round(t.score * 100)}%` }} className={t.score >= r.directScore ? 'good' : ''} /></div>
              <b>{Math.round(t.score * 100)}%</b> <span className="chip muted">{t.tag || '–'}</span> {t.q}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
