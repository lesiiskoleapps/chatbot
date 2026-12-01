// Offline tests for the brain (no database, no WhatsApp, no AI). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold } from '../src/engine/normalize.js';
import { Matcher } from '../src/engine/matcher.js';
import { extractPhones, extractName, saysSameNumber } from '../src/engine/leads.js';
import { SCRIPT_KNOWLEDGE, DEFAULT_SETTINGS } from '../src/engine/defaults.js';
import { respond, findAnswers } from '../src/engine/bot.js';
import { looksRelated } from '../src/engine/normalize.js';

const entries = SCRIPT_KNOWLEDGE.map((e, i) => ({ ...e, _id: 'k' + i }));
const byId = new Map(entries.map((e) => [e._id, e]));
const m = new Matcher().build(entries);
const entryOf = (id) => byId.get(id);
const settings = structuredClone(DEFAULT_SETTINGS);
settings.ai.enabled = false;

// Real-style questions NOT copied from the training list
const CASES = [
  ['pantiye gana kiyada?', 'price'],
  ['fees kiyada', 'price'],
  ['How much is it?', 'price'],
  ['masayakata kiyada', 'monthly'],
  ['masen masata gewanna puluwanda', 'pay_once'],
  ['mulu gana 18000 neda', 'not_18000'],
  ['sir la kawda', 'teachers'],
  ['ගුරුවරු කවුද උගන්වන්නේ', 'teachers'],
  ['class thiyenne kawadada', 'times'],
  ['recording denawada', 'recordings'],
  ['පන්තියට එන්න බැරි උනොත් මොකද කරන්නේ', 'recordings'],
  ['english medium thiyenawada', 'medium'],
  ['මාස 6න් syllabus එක ඉවර කරන්න පුළුවන්ද', 'six_months'],
  ['kohomada join wenne', 'how_join'],
  ['ICT thiyenawada', 'ict'],
  ['bio subject thiyenawada', 'other_streams'],
  ['mula idan uganwanawada', 'from_beginning'],
  ['tute set eka thama awe na', 'hotline'],
  ['mama job ekak karana kenek', 'job'],
  ['zoom da class', 'live_zoom'],
  ['Hi', 'intro'],
  ['ආයුබෝවන්', 'intro'],
  ['vistara denna', 'intro'],
  ['Hello, A/L commerce class details', 'intro'],
];

test('fold makes spellings alike', () => {
  assert.equal(fold('keeyada'), fold('kiyadha'));
  assert.equal(fold('ගාස්තුව'), fold('ගාස්තූව'));
  assert.equal(fold('ළමයා'), fold('ලමයා'));
});

test('script questions are matched without AI', () => {
  const misses = [];
  for (const [q, tag] of CASES) {
    const hits = findAnswers(q, settings, m, entryOf);
    const got = hits[0]?.entry.tag;
    if (got !== tag) misses.push(`${q} -> ${got || 'none'} (${m.search(q, 1)[0]?.score.toFixed(2)} ${entryOf(m.search(q, 1)[0]?.id)?.tag}) expected ${tag}`);
  }
  assert.ok(misses.length <= 2, 'misses:\n' + misses.join('\n'));
  if (misses.length) console.log('acceptable misses:\n' + misses.join('\n'));
});

test('two questions in one message get two answers', () => {
  const hits = findAnswers('ගුරුවරු කවුද? පන්ති තියෙන්නේ කවදද?', settings, m, entryOf);
  assert.deepEqual(hits.map((h) => h.entry.tag).sort(), ['teachers', 'times']);
});

test('unrelated messages are not related', () => {
  assert.equal(looksRelated('bro mata phone ekak ganna one'), false);
  assert.equal(looksRelated('ගාස්තුව කීයද'), true);
});

test('phone + name extraction', () => {
  assert.deepEqual(extractPhones('Kamal 077 123 4567'), ['94771234567']);
  assert.deepEqual(extractPhones('+94 71-234-5678'), ['94712345678']);
  assert.deepEqual(extractPhones('my no 0112345678'), ['94112345678']);
  assert.deepEqual(extractPhones('price 7500'), []);
  assert.equal(extractName('Kamal Perera 0771234567'), 'Kamal Perera');
  assert.equal(extractName('මගේ නම නිමාලි'), 'නිමාලි');
  assert.equal(extractName('ගාස්තුව කීයද'), '');
  assert.equal(extractName('Nihal'), 'Nihal');
  assert.ok(saysSameNumber('මේ අංකයම'));
  assert.ok(saysSameNumber('me number ekata call karanna'));
});

function fakeStore() {
  const leads = [];
  return {
    leads,
    findLeadByPhone: async (phone) => leads.find((l) => l.phone === phone) || null,
    createLead: async (d) => { const l = { _id: 'L' + leads.length, duplicates: [], ...d }; leads.push(l); return l; },
    addDuplicate: async (lead, dup) => { lead.duplicates.push(dup); },
    askAI: async () => { throw new Error('no ai in tests'); },
    saveAIAnswer: async () => {},
  };
}
const newContact = (id, phone = '') => ({ _id: id, key: 'test:' + id, channel: 'test', phone, state: 'chat', pending: { name: '', phone: '' }, botReplies: 0, lastCtaAt: -99 });

test('guided script: hi → shy → subjects (only asked ones) → program → lead; same number → duplicate', async () => {
  const store = fakeStore();
  const run = (c, text) => respond({ contact: c, text, settings, store, m, entryOf });
  const a = newContact('A', '94770000001');
  let r = await run(a, 'Hi');
  assert.match(r.reply, /1st shy/);
  r = await run(a, '2nd shy');
  assert.match(r.reply, /විෂයන් මොනවද/);
  r = await run(a, 'Econ , Bs , Dancing');
  assert.match(r.reply, /BS, Econ/);
  assert.match(r.reply, /1,000/);                 // 2 subjects monthly
  assert.doesNotMatch(r.reply, /Dancing|Accounting/);
  r = await run(a, 'ඔව්');
  assert.match(r.reply, /Smart Quiz/);
  assert.match(r.reply, /මාස හයෙන් A\/L Commerce/);   // 2nd shy → pass line
  assert.match(r.reply, /දුරකථන අංකය/);
  r = await run(a, 'Kamal Perera 0771234567');
  assert.ok(r.meta.leadCreated);
  assert.match(r.reply, /facebook\.com/);        // closing message with videos
  assert.deepEqual(store.leads[0].subjects, ['BS', 'Econ']);
  assert.equal(store.leads[0].shy, 2);

  const b = newContact('B', '94770000002');
  r = await run(b, 'mage nama Nimal 077-123-4567');
  assert.ok(r.meta.duplicate, 'second person with same phone = duplicate');
  assert.equal(store.leads.length, 1, 'no second lead');
  assert.equal(store.leads[0].duplicates.length, 1);
});

test('guided script: 1st shy + one subject; unsupported subjects only', async () => {
  const store = fakeStore();
  const run = (c, text) => respond({ contact: c, text, settings, store, m, entryOf });
  const a = newContact('A1');
  await run(a, 'A/L Commerce පන්ති ගැන විස්තර දැනගන්න කැමතියි');
  let r = await run(a, '1st shy කරන කෙනෙක්');
  r = await run(a, 'Econ , Logic , Dancing');
  assert.match(r.reply, /Econ/);
  assert.match(r.reply, /500\/=/);
  r = await run(a, 'ow');
  assert.doesNotMatch(r.reply, /මාස හයෙන් A\/L Commerce ගොඩ/);   // 1st shy: no pass line
  const c = newContact('C1');
  await run(c, 'hi');
  await run(c, '3rd shy');
  r = await run(c, 'ICT, Logic');
  assert.match(r.reply, /Business Studies, Econ, Accounting/);
  r = await run(c, 'subject 3ma');
  assert.match(r.reply, /1,250/);
});

test('conversation: name first, then "this number"', async () => {
  const store = fakeStore();
  const run = (c, text) => respond({ contact: c, text, settings, store, m, entryOf });
  const c = newContact('C', '94775555555');
  await run(c, 'register wenne kohomada');
  let r = await run(c, 'Sunil');
  assert.equal(c.state, 'awaiting_phone');
  r = await run(c, 'මේ අංකයම');
  assert.ok(r.meta.leadCreated);
  assert.equal(store.leads[0].phone, '94775555555');
  assert.equal(store.leads[0].name, 'Sunil');
});

test('conversation: phone first, then name', async () => {
  const store = fakeStore();
  const run = (c, text) => respond({ contact: c, text, settings, store, m, entryOf });
  const c = newContact('D');
  let r = await run(c, '0712223334');
  assert.equal(c.state, 'awaiting_name');
  r = await run(c, 'Chamari');
  assert.ok(r.meta.leadCreated);
  assert.equal(store.leads[0].name, 'Chamari');
});

test('unrelated message without AI → no reply', async () => {
  const r = await respond({ contact: newContact('E'), text: 'bro mata phone ekak ganna one', settings, store: fakeStore(), m, entryOf });
  assert.equal(r.reply, null);
  assert.ok(r.meta.ignored);
});

test('related but unknown without AI → hold message + unanswered', async () => {
  const r = await respond({ contact: newContact('F'), text: 'A/L exam eka 2027 da?', settings, store: fakeStore(), m, entryOf });
  assert.ok(r.meta.unanswered);
  assert.match(r.reply, /ගුරු මණ්ඩලයට/);
  assert.ok(!r.meta.toTrainer, 'no trainers → no task');
});

test('AI fallback is used only when needed and can say NO_REPLY', async () => {
  const s = structuredClone(DEFAULT_SETTINGS);
  s.ai.enabled = true;
  let calls = 0;
  const store = { ...fakeStore(), askAI: async ({ message }) => { calls++; return /cricket/.test(message) ? { text: null, related: false, tokens: 50 } : { text: 'AI answer', related: true, tokens: 120 }; } };
  const { config } = await import('../src/config.js');
  const old = config.openaiKey; config.openaiKey = 'test';
  try {
    let r = await respond({ contact: newContact('G'), text: 'ගුරුවරු කවුද', settings: s, store, m, entryOf });
    assert.equal(r.meta.source, 'kb'); assert.equal(calls, 0, 'trained answer = 0 AI calls');
    r = await respond({ contact: newContact('H'), text: 'exam eka 2027 da class eka', settings: s, store, m, entryOf });
    assert.equal(r.meta.source, 'ai'); assert.equal(calls, 1);
    r = await respond({ contact: newContact('I'), text: 'who won the cricket match', settings: s, store, m, entryOf });
    assert.equal(r.reply, null);
  } finally { config.openaiKey = old; }
});

test('unknown course question → trainers first (not AI)', async () => {
  const s = structuredClone(DEFAULT_SETTINGS);
  let aiCalls = 0;
  const store = { ...fakeStore(), hasTrainers: async () => true, askAI: async () => { aiCalls++; return { text: 'x', related: true }; } };
  const r = await respond({ contact: newContact('T'), text: 'A/L exam eka 2027 da?', settings: s, store, m, entryOf });
  assert.ok(r.meta.toTrainer);
  assert.equal(aiCalls, 0);
  const u = await respond({ contact: newContact('T2'), text: 'bro mata phone ekak ganna one', settings: s, store, m, entryOf });
  assert.ok(!u.meta.toTrainer, 'unrelated is never sent to trainers');
});
