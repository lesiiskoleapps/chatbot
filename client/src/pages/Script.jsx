import { useEffect, useState } from 'react';
import { api, fmtDate, waFormat } from '../api.js';
import { toast } from '../components/ui.jsx';

const PRICE_LABEL = { m1: '1 subject / month', m2: '2 subjects / month', m3: '3 subjects / month', p1: '1 subject / 6 months', p2: '2 subjects / 6 months', p3: '3 subjects / 6 months' };

export default function Script() {
  const [d, setD] = useState(null);
  const [text, setText] = useState('');
  const [mode, setMode] = useState('quick');
  const [autoApply, setAutoApply] = useState(true);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');

  const load = () => api('/admin/script').then((r) => { setD(r); setText(r.text); setMode(r.mode); setAutoApply(r.autoApply); });
  useEffect(() => { load(); }, []);

  const run = async (label, fn) => { setBusy(label); try { await fn(); } catch (e) { toast(e.message, 'err'); } finally { setBusy(''); } };

  const upload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    run('upload', async () => {
      if (file.name.toLowerCase().endsWith('.docx')) {
        const base64 = await new Promise((ok, bad) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = bad; fr.readAsDataURL(file); });
        const r = await api('/admin/script/docx', { method: 'POST', body: { base64 } });
        setText(r.text);
      } else setText(await file.text());
      setPreview(null);
      toast('Script loaded – check it, then Save');
    });
  };

  const save = () => run('save', async () => {
    const r = await api('/admin/script', { method: 'PUT', body: { text, autoApply, mode } });
    toast(r.applied ? `✅ Saved & bot updated: ${r.applied} script answers${r.tokens ? ` (${r.tokens} tokens)` : ''}` : '✅ Script saved');
    setPreview(null);
    load();
  });
  const doPreview = () => run('preview', async () => setPreview(await api('/admin/script/preview', { method: 'POST', body: { text, mode } })));
  const apply = () => run('apply', async () => {
    const r = await api('/admin/script/apply', { method: 'POST', body: { text, entries: preview.entries, prices: preview.prices, facts: preview.facts } });
    toast(`✅ Bot updated: ${r.applied} script answers`);
    setPreview(null);
    load();
  });
  const fix = () => run('fix', async () => { const r = await api('/admin/script/fix', { method: 'POST', body: { text } }); setText(r.text); toast('Spelling fixed'); });

  if (!d) return <div className="loading">Loading…</div>;
  return (
    <div>
      <div className="page-head">
        <h1>📜 Script</h1>
        <div className="row gap wrap">
          <label className="btn">⬆ Upload .docx / .txt<input type="file" accept=".docx,.txt,.md" hidden onChange={upload} /></label>
          <button className="btn primary" disabled={!!busy} onClick={save}>{busy === 'save' ? 'Saving…' : autoApply ? '💾 Save & update bot' : '💾 Save'}</button>
        </div>
      </div>
      <p className="muted small">
        Change the call-center script here (or upload the Word file). With <b>auto update</b> on, saving rebuilds the bot's script answers straight away.
        Answers you trained yourself are kept. {d.updatedAt && `Last update: ${fmtDate(d.updatedAt)}.`} Now: {d.counts.script} script answers · {d.counts.trained} trained answers.
      </p>
      <div className="card">
        <div className="row gap wrap">
          <label className="check"><input type="checkbox" checked={autoApply} onChange={(e) => setAutoApply(e.target.checked)} /> Auto update the bot when I save</label>
          <select value={mode} onChange={(e) => setMode(e.target.value)} style={{ width: 'auto' }}>
            <option value="quick">Quick – no AI, 0 tokens</option>
            <option value="ai" disabled={!d.aiReady}>AI – fixes Sinhala + many question examples (one-time tokens){d.aiReady ? '' : ' – needs API key'}</option>
          </select>
          <span className="grow" />
          <button className="btn small" disabled={!!busy} onClick={fix}>✓ Fix Sinhala spelling</button>
          <button className="btn small" disabled={!!busy} onClick={doPreview}>{busy === 'preview' ? 'Reading…' : '👁 Preview answers'}</button>
        </div>
        <textarea className="script-text mt" rows={22} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="small muted">Tip: write questions as <code>H1. question</code> and answers as <code>B. answer</code>. Prices like “විෂයන් තුනෙන් දෙකක් සඳහා මාසිකව රු. 1000/=” update the price values automatically.</p>
      </div>

      {preview && (
        <div className="card">
          <div className="row gap wrap">
            <h3 className="grow">Preview – {preview.entries.length} answers{preview.tokens ? ` · ${preview.tokens} tokens used` : ''}</h3>
            <button className="btn" onClick={() => setPreview(null)}>Close</button>
            <button className="btn primary" disabled={!!busy} onClick={apply}>✅ Apply to bot</button>
          </div>
          {Object.keys(preview.prices || {}).length > 0 && (
            <div className="row gap wrap mt">{Object.entries(preview.prices).map(([k, v]) => <span key={k} className="chip info">{PRICE_LABEL[k] || k}: Rs {v}</span>)}</div>
          )}
          <div className="kb-list mt">
            {preview.entries.map((e, i) => (
              <div key={i} className="kb-card">
                <div className="kb-head">{e.tag && <span className="chip muted">{e.tag}</span>}{e.keptFromBuiltIn && <span className="chip info">kept (not in this script)</span>}<small className="muted">{e.questions.length} question examples</small></div>
                <div className="kb-qs">{e.questions.slice(0, 8).map((q, j) => <span key={j} className="q-chip">{q}</span>)}</div>
                <div className="kb-answer" dangerouslySetInnerHTML={{ __html: waFormat(e.answer) }} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
