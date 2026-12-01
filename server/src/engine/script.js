// Script editor: turn a call-center script (text or .docx) into the bot's script answers.
// quick = local parser (0 tokens) · ai = AI reads it once, fixes Sinhala and writes many question examples.
import Knowledge from '../models/Knowledge.js';
import { SCRIPT_KNOWLEDGE } from './defaults.js';
import { Matcher } from './matcher.js';
import { getSettings, updateSettings } from './settings.js';
import { retrain } from './knowledge.js';
import { aiAvailable, chat, currentModel } from './llm.js';
import { parseShy, parseSubjects, isMostlySubjects, YES } from './flow.js';

// Scenario lines ("2nd shy", "Econ, Bs", "ඔව්") are handled by the guided flow, not as answers
const isFlowStep = (q) => parseShy(q, true) > 0 || YES.test(q) || /^මේක තවත්/.test(q)
  || ((parseSubjects(q).offered.length + parseSubjects(q).other.length) >= 2 && isMostlySubjects(q));

// Common Sinhala typing mistakes → correct spelling
const FIXES = [
  [/පුලුවන්/g, 'පුළුවන්'], [/පුලුවන/g, 'පුළුවන'], [/මාසක(\s)/g, 'මාසික$1'], [/අපිි/g, 'අපි'], [/(^|\s)ඔවු(?=\s|$|[,.!])/g, '$1ඔව්'],
  [/ප්ත්‍ර/g, 'පත්‍ර'], [/කරන්නෙ(?=\s|$)/g, 'කරන්නේ'], [/අදාලව/g, 'අදාළව'], [/අදාල(?=\s)/g, 'අදාළ'], [/සදහා/g, 'සඳහා'], [/ඉදන්/g, 'ඉඳන්'],
  [/Quizz/gi, 'Quiz'], [/(^|\s)ඔයට(?=\s)/g, '$1ඔයාට'], [/සම්බ්න්ධ/g, 'සම්බන්ධ'], [/තියන්නේ/g, 'තියෙන්නේ'], [/තියනවා/g, 'තියෙනවා'], [/Commerece/g, 'Commerce'],
  [/(^|\s)කෙට්(?=\s)/g, '$1කෙටි'], [/(^|\s)ඕනි(?=\s)/g, '$1ඕනේ'], [/වීඩීයෝ/g, 'වීඩියෝ'], [/(\S)\s+,/g, '$1,'], [/ ([.!?])/g, '$1'],
];
export function fixSinhala(text = '') {
  let t = String(text).normalize('NFC');
  t = t.replace(/(?<!්)‍/g, '');   // stray zero-width joiners (keep the ones in ක්‍ය, ප්‍ර …)
  for (const [re, to] of FIXES) t = t.replace(re, to);
  return t.replace(/[ \t]{2,}/g, ' ').trim();
}

const num = (s) => String(s).replace(/[^\d]/g, '');
const fmt = (n) => Number(n).toLocaleString('en-US');

/** Prices like "විෂයන් තුනෙන් දෙකක් සඳහා මාසිකව රු. 1000" */
export function parsePrices(text) {
  const out = {};
  for (const line of String(text).split('\n')) {
    const amount = line.match(/(?:රු|rs)\.?\s*([\d,]{3,})/i)?.[1] || line.match(/([\d,]{3,})\s*\/=/)?.[1];
    if (!amount) continue;
    const n = /දෙකක්|දෙකට|(^|\s)2\s*(ක්|subjects?)/.test(line) ? 2 : /එකක්|එකකට|(^|\s)1\s*(ක්|subject)/.test(line) ? 1 : /තුනක්|තුනම|තුනට|(^|\s)3\s*(ක්|subjects?)/.test(line) ? 3 : 0;
    if (!n) continue;
    if (/මාසිකව|මාසයකට|per month|monthly/i.test(line)) out['m' + n] = fmt(num(amount));
    else if (/මාස\s*(හය|6)|6\s*months/i.test(line)) out['p' + n] = fmt(num(amount));
  }
  return out;
}

const HEADING_HINT = /පාඨමාලාවෙන් ලැබෙන දේ|අපේ ගුරුවරු|පන්ති පැවැත්වෙන වේලාවන්|ලැබෙනවද|පුළුවන්ද|පුලුවන්ද|\?\s*$/;

/** Local parser: H./B. question-answer pairs + "question?" sections. */
export function parseScript(text) {
  const lines = fixSinhala(text).split('\n').map((l) => l.trim());
  const pairs = [];
  let cur = null;
  const push = () => { if (cur && cur.q && cur.a.length) pairs.push({ q: cur.q, a: cur.a.join('\n').trim() }); cur = null; };
  for (const line of lines) {
    if (!line) continue;
    const h = line.match(/^(?:H|Q|Human|ප්‍රශ්නය)\s*\d*\s*[.):-]\s*(.+)/i);
    const b = line.match(/^(?:B|A|Bot|පිළිතුර)\s*\d*\s*[.):-]\s*(.*)/i);
    if (h && !/^bot/i.test(line)) { push(); cur = { q: h[1].trim(), a: [] }; continue; }
    if (b && cur && !cur.a.length) { if (b[1]) cur.a.push(b[1].trim()); continue; }
    if (HEADING_HINT.test(line) && line.length < 90 && !/^[✅•-]/.test(line)) { push(); cur = { q: line.replace(/^\d+[.)]\s*/, ''), a: [] }; continue; }
    if (cur && cur.a.length < 25) cur.a.push(line);
  }
  push();
  return pairs.filter((p) => p.a.length > 3 && p.q.length > 1);
}

/** Give each parsed Q&A the tag + question examples of the closest built-in answer (keeps Singlish matching good). */
function enrich(pairs) {
  const base = SCRIPT_KNOWLEDGE.map((e, i) => ({ ...e, _id: 'b' + i }));
  const m = new Matcher().build(base);
  const out = [];
  for (const p of pairs.filter((x) => !isFlowStep(x.q))) {
    const top = m.search(p.q, 1)[0];
    const near = top && top.score >= 0.45 ? base[Number(top.id.slice(1))] : null;
    const tag = /shy/i.test(p.a) && p.a.length < 160 ? 'intro' : near?.tag || '';
    const existing = out.find((x) => x.tag && x.tag === tag);
    if (existing) { if (!existing.questions.includes(p.q)) existing.questions.push(p.q); continue; }
    const questions = [p.q, ...(near ? near.questions : [])];
    out.push({ tag, questions: [...new Set(questions)], answer: tag === 'intro' ? '{{welcome}}\n{{askShy}}' : p.a, source: 'script', status: 'active' });
  }
  return out;
}

/** Quick mode (0 tokens): parsed answers + built-in topics the script doesn't mention. */
export function quickEntries(text) {
  const entries = enrich(parseScript(text));
  for (const b of SCRIPT_KNOWLEDGE) if (!entries.some((e) => e.tag === b.tag)) entries.push({ ...b, keptFromBuiltIn: true });
  return entries;
}

/** AI: one call reads the whole script and returns clean answers + many question examples. */
async function generateWithAI(text, settings) {
  const system = `You convert a Sri Lankan tuition class call-center script into chatbot knowledge. Output JSON only:
{"prices":{"m1":"","m2":"","m3":"","p1":"","p2":"","p3":""},"facts":"short English facts for an AI (prices, subjects, teachers, times, what is included, how to join)","entries":[{"tag":"","questions":[""],"answer":""}]}
Rules:
- m1/m2/m3 = monthly fee for 1/2/3 subjects, p1/p2/p3 = 6-month fee (numbers with commas, e.g. "1,250"). Empty string if not in the script.
- One entry per distinct customer question/topic in the script (also the Details sections). Merge duplicates.
- questions: 8-14 ways customers write it: Sinhala script, Singlish (Sinhala in English letters, e.g. "fee kiyada", "panthi kawadada"), short English. Include the script's own question.
- answer: the script's answer in natural, correct Sinhala (fix spelling mistakes), WhatsApp style, short, may use *bold* and ✅ bullets. Keep English subject names (BS, Econ, Accounting). Never invent facts.
- Use these tags when they fit: intro (greeting / wants details → asks 1st/2nd/3rd shy), price, monthly, pay_once, subject_prices, how_join, ict, other_streams, from_beginning, hotline, job, features, teachers, times, six_months, recordings, medium, live_zoom, app_quiz, free_extras. Otherwise a short english tag.`;
  const { text: out, pt, ct } = await chat({
    model: currentModel(settings), json: true, maxTokens: 16000, effort: 'low', timeoutMs: 280000,
    messages: [{ role: 'system', content: system }, { role: 'user', content: String(text).slice(0, 30000) }],
  });
  const data = JSON.parse(out.replace(/^```json\s*|```\s*$/g, ''));
  const entries = (data.entries || []).filter((e) => e && e.answer && Array.isArray(e.questions) && e.questions.length)
    .map((e) => ({ tag: String(e.tag || ''), questions: [...new Set(e.questions.map((q) => String(q).trim()).filter(Boolean))], answer: fixSinhala(e.tag === 'intro' ? '{{welcome}}\n{{askShy}}' : e.answer), source: 'script', status: 'active' }));
  const prices = Object.fromEntries(Object.entries(data.prices || {}).filter(([k, v]) => /^[mp][123]$/.test(k) && num(v)).map(([k, v]) => [k, fmt(num(v))]));
  return { entries, prices, facts: String(data.facts || '').trim(), tokens: pt + ct };
}

/** Build a preview (nothing saved). */
export async function generateScript(text, mode = 'quick') {
  const settings = await getSettings();
  const clean = fixSinhala(text);
  if (mode === 'ai') {
    if (!aiAvailable(settings)) throw new Error('AI mode needs OPENAI_API_KEY and AI turned on (Settings). Use Quick mode.');
    const r = await generateWithAI(clean, settings);
    return { mode, ...r, prices: { ...parsePrices(clean), ...r.prices } };
  }
  return { mode, entries: quickEntries(clean), prices: parsePrices(clean), facts: '', tokens: 0 };
}

/** Replace the script answers (trained answers stay) + update prices / facts / saved script text. */
export async function applyScript({ text, entries, prices = {}, facts = '' }) {
  if (!Array.isArray(entries) || !entries.length) throw new Error('Nothing to apply');
  const docs = entries.map((e) => ({ tag: e.tag || '', questions: (e.questions || []).filter(Boolean), answer: fixSinhala(e.answer), source: 'script', status: 'active' })).filter((e) => e.questions.length && e.answer);
  await Knowledge.deleteMany({ source: 'script' });
  await Knowledge.insertMany(docs);
  const cur = await getSettings();
  await updateSettings({
    vars: { ...cur.vars, ...prices },
    ...(facts ? { facts } : {}),
    script: { ...cur.script, text: text ?? cur.script.text, updatedAt: new Date().toISOString() },
  });
  const model = await retrain();
  return { applied: docs.length, prices, model };
}

/** Save script text; with auto-apply on, regenerate + apply straight away. */
export async function saveScript({ text, autoApply, mode }) {
  const cur = await getSettings();
  await updateSettings({ script: { ...cur.script, text, autoApply: autoApply ?? cur.script.autoApply, mode: mode || cur.script.mode } });
  const s = await getSettings();
  if (!s.script.autoApply) return { saved: true, applied: 0 };
  const gen = await generateScript(text, s.script.mode);
  const r = await applyScript({ text, entries: gen.entries, prices: gen.prices, facts: gen.facts });
  return { saved: true, ...r, tokens: gen.tokens };
}

/** .docx (base64) → plain text */
export async function docxToText(base64) {
  const mammoth = (await import('mammoth')).default;
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(base64, 'base64') });
  return value.replace(/\n{3,}/g, '\n\n').trim();
}
