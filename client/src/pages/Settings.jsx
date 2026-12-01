import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { toast } from '../components/ui.jsx';

const MSG_LABELS = {
  welcome: 'Welcome (first message)',
  askShy: 'Step 1 – ask 1st / 2nd / 3rd shy',
  askSubjects: 'Step 2 – ask subjects',
  subjectsNone: 'Only BS / Econ / Accounting available',
  priceOffer: 'Step 3 – price for their subjects ({{subjects}} {{countText}} {{monthly}} {{sixMonth}})',
  pitch: 'Step 4 – about the program',
  pitchPass: 'Step 4 extra line for 2nd / 3rd shy',
  notInterested: 'Not interested',
  cta: 'Ask for name + phone',
  askName: 'Ask for name (got phone)',
  askPhone: 'Ask for phone (got name)',
  leadSaved: 'Lead saved – thank you + videos ({{name}} {{phone}})',
  duplicate: 'Number already registered ({{phone}})',
  hold: 'Unknown question – sent to trainers',
  thanks: 'Reply to “thanks / ok” after lead',
  media: 'Reply to voice / photo',
};
const VAR_LABELS = {
  courseName: 'Course name', m1: '1 subject – per month', m2: '2 subjects – per month', m3: '3 subjects – per month',
  p1: '1 subject – 6 months', p2: '2 subjects – 6 months', p3: '3 subjects – 6 months', hotline: 'Hotline number',
};

function ModelPicker({ value, onChange, envModel }) {
  const [list, setList] = useState(null);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);
  useEffect(() => { api('/admin/ai/models').then(setList).catch(() => {}); }, []);
  const models = list?.models || [];
  const custom = value && !models.includes(value);
  const test = async () => {
    setTesting(true); setResult(null);
    try { setResult(await api('/admin/ai/test', { method: 'POST', body: { model: value || undefined } })); }
    catch (e) { setResult({ error: e.message }); } finally { setTesting(false); }
  };
  return (
    <div className="model-picker">
      <label>Model {list && <small className="muted">({list.live ? 'live list from your OpenAI account' : 'built-in list'})</small>}
        <select value={custom ? '__custom' : value} onChange={(e) => onChange(e.target.value === '__custom' ? (value || '') : e.target.value)}>
          <option value="">⭐ Latest default ({envModel})</option>
          {models.map((m) => <option key={m} value={m}>{m}{m === list?.latest ? '  – latest' : ''}{/luna|nano|mini/.test(m) ? '  – lowest cost' : ''}</option>)}
          <option value="__custom">Other (type the model id)…</option>
        </select>
      </label>
      {custom && <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="model id" />}
      <button type="button" className="btn small" disabled={testing} onClick={test}>{testing ? 'Testing…' : '▶ Test model'}</button>
      {result && (result.error ? <div className="error small">{result.error}</div>
        : <div className="small ok-t">✅ {result.model}: “{result.reply}” · {result.tokens} tokens · {(result.ms / 1000).toFixed(1)} s</div>)}
    </div>
  );
}

export default function Settings() {
  const [s, setS] = useState(null);
  const [meta, setMeta] = useState({});
  useEffect(() => { api('/admin/settings').then((r) => { setS(r.settings); setMeta(r); }); }, []);
  if (!s) return <div className="loading">Loading…</div>;
  const set = (path, v) => {
    const next = structuredClone(s);
    const keys = path.split('.');
    let o = next;
    keys.slice(0, -1).forEach((k) => { o = o[k]; });
    o[keys.at(-1)] = v;
    setS(next);
  };
  const save = async () => {
    const { report, ...body } = s;   // report groups are saved on the WhatsApp / Reports pages
    const r = await api('/admin/settings', { method: 'PUT', body });
    setS(r.settings);
    toast('✅ Settings saved');
  };
  const resetMsg = (k) => set('messages.' + k, meta.defaults.messages[k]);

  return (
    <div className="settings">
      <div className="page-head"><h1>⚙️ Settings</h1><button className="btn primary" onClick={save}>💾 Save</button></div>

      <div className="card">
        <h3>Bot</h3>
        <label className="check"><input type="checkbox" checked={s.botEnabled} onChange={(e) => set('botEnabled', e.target.checked)} /> Bot replies automatically (WhatsApp + web)</label>
        <label className="check"><input type="checkbox" checked={s.publicChatEnabled} onChange={(e) => set('publicChatEnabled', e.target.checked)} /> Public web chat page (/chat) is open</label>
        <label className="check"><input type="checkbox" checked={s.bot.guidedFlow !== false} onChange={(e) => set('bot.guidedFlow', e.target.checked)} /> Follow the script order: shy → subjects → price → program → name + phone</label>
        <div className="form-grid mt">
          <label>Trained answer match needed (%)<input type="number" min="20" max="95" value={Math.round(s.bot.directScore * 100)} onChange={(e) => set('bot.directScore', +e.target.value / 100)} /></label>
          <label>Ask name + phone every N replies<input type="number" min="1" max="10" value={s.bot.ctaEvery} onChange={(e) => set('bot.ctaEvery', +e.target.value)} /></label>
          <label>Wait for more messages (seconds)<input type="number" min="0" max="30" value={s.bot.debounceSeconds} onChange={(e) => set('bot.debounceSeconds', +e.target.value)} /></label>
          <label>After staff reply, pause bot (minutes, 0 = until resume)<input type="number" min="0" value={s.bot.autoResumeMinutes} onChange={(e) => set('bot.autoResumeMinutes', +e.target.value)} /></label>
          <label>Max bot replies per chat per hour<input type="number" min="1" value={s.bot.maxRepliesPerHour} onChange={(e) => set('bot.maxRepliesPerHour', +e.target.value)} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={s.bot.holdWhenUnknown} onChange={(e) => set('bot.holdWhenUnknown', e.target.checked)} /> Unknown course question → send “staff will answer” message</label>
        <label className="check"><input type="checkbox" checked={s.bot.localGate} onChange={(e) => set('bot.localGate', e.target.checked)} /> Don't call AI for messages that are clearly not about the course (saves tokens)</label>
        <label className="check"><input type="checkbox" checked={s.bot.replyToMedia} onChange={(e) => set('bot.replyToMedia', e.target.checked)} /> Reply to voice notes / photos asking to type</label>
      </div>

      <div className="card">
        <h3>Prices & values <small className="muted">used in answers as {'{{name}}'}</small></h3>
        <div className="form-grid">
          {Object.keys(VAR_LABELS).map((k) => (
            <label key={k}>{VAR_LABELS[k]} <code>{`{{${k}}}`}</code><input value={s.vars[k] ?? ''} onChange={(e) => set('vars.' + k, e.target.value)} /></label>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Fixed messages</h3>
        {Object.keys(MSG_LABELS).map((k) => (
          <div key={k} className="msg-field">
            <div className="row"><label className="lbl grow">{MSG_LABELS[k]}</label><button className="link-btn" onClick={() => resetMsg(k)}>reset</button></div>
            <textarea rows={3} value={s.messages[k] || ''} onChange={(e) => set('messages.' + k, e.target.value)} />
          </div>
        ))}
      </div>

      <div className="card">
        <h3>AI fallback (low tokens)</h3>
        <p className="small">{meta.aiKeySet ? `✅ API key set (latest default: ${meta.envModel})` : '⚠️ No OPENAI_API_KEY in server/.env – the bot works with trained answers only (0 tokens).'}</p>
        <label className="check"><input type="checkbox" checked={s.ai.enabled} onChange={(e) => set('ai.enabled', e.target.checked)} /> Use AI when no trained answer matches</label>
        <label className="check"><input type="checkbox" checked={s.ai.autoLearn} onChange={(e) => set('ai.autoLearn', e.target.checked)} /> Remember AI answers (next time 0 tokens) – review them in Training</label>
        <ModelPicker value={s.ai.model} onChange={(v) => set('ai.model', v)} envModel={meta.envModel} />
        <div className="form-grid">
          <label>Thinking (reasoning effort)
            <select value={s.ai.reasoningEffort ?? 'low'} onChange={(e) => set('ai.reasoningEffort', e.target.value)}>
              <option value="none">none – fewest tokens (not all models)</option>
              <option value="low">low – recommended</option>
              <option value="medium">medium</option>
              <option value="high">high – most tokens</option>
              <option value="">don't send (older models)</option>
            </select>
          </label>
          <label>Max reply tokens (incl. thinking)<input type="number" min="100" max="4000" value={s.ai.maxTokens} onChange={(e) => set('ai.maxTokens', +e.target.value)} /></label>
          <label>Past messages sent to AI<input type="number" min="0" max="10" value={s.ai.historyMessages} onChange={(e) => set('ai.historyMessages', +e.target.value)} /></label>
        </div>
        <p className="small muted">Order: script answers (0 tokens) → trainers → AI only when needed. Cheapest current models: names with “luna”, “mini” or “nano”.</p>
        <label className="lbl">Course facts for the AI <small>(English = fewer tokens; AI still replies in Sinhala)</small></label>
        <textarea rows={12} value={s.facts} onChange={(e) => set('facts', e.target.value)} />
      </div>
      <div className="row"><span className="grow" /><button className="btn primary" onClick={save}>💾 Save</button></div>
    </div>
  );
}
