// The bot's brain: lead capture → trained answers (0 tokens) → AI fallback (few tokens) → ignore unrelated.
import Message from '../models/Message.js';
import Lead from '../models/Lead.js';
import Knowledge from '../models/Knowledge.js';
import { getSettings, fill } from './settings.js';
import { matcher } from './matcher.js';
import { getEntry, markUsed, retrain, ensureModelFresh } from './knowledge.js';
import { extractPhones, extractName, saysSameNumber, introducesName, displayPhone } from './leads.js';
import { looksRelated } from './normalize.js';
import { aiAvailable, askAI } from './llm.js';
import { parseShy, parseSubjects, isMostlySubjects, priceFor, YES, NO } from './flow.js';
import Trainer from '../models/Trainer.js';

const ACK = /^(ok+|okay|oki|okk|ඔක්කේ|හරි|hari|ela|එල|එළ|niyamai|නියමයි|thanks|thank you|thank u|thx|tnx|ty|ස්තුතියි|sthuthi|stuti|isthuthi|ow|ov|ඔව්|ඔව්වා|yes|👍|🙏|❤️|😊|👌)[\s.!🙏👍😊❤️👌]*$/iu;
const ASKS_DETAILS = /දුරකථන අංකය|phone number|අංකය එවන්න/;
const PRICEISH = /ganna|ගන්න|ගන්නේ|kiyada|keeyada|කීයද|price|fee|ගාණ|ගාස්තු|gana|witharak|vitharak|විතරක්|only|karanawa|කරනවා|karanne|කරන්නේ|subject|විෂය/i;
const ABOUT_OTHER = /sir|සර්|teacher|ගුරු|time|වෙලාව|වේලාව|kauda|කවුද|kawadada|කවදද|kiyatada|කීයටද|recording|රෙකෝඩ්|day|දවස/i;
const FLOW_TAGS = ['price', 'subject_prices', 'job', 'how_join'];

let trainersCache = { at: 0, any: false };
async function hasActiveTrainers() {
  if (Date.now() - trainersCache.at < 30000) return trainersCache.any;
  trainersCache = { at: Date.now(), any: Boolean(await Trainer.exists({ active: true })) };
  return trainersCache.any;
}
export function resetTrainerCache() { trainersCache.at = 0; }

/** Trained answers for a message. A message with two questions can get two answers. */
export function findAnswers(text, settings, m = matcher, entryOf = getEntry) {
  const direct = settings.bot.directScore;
  const parts = [text, ...String(text).split(/[?\n!.,;]+|\s(?:saha|සහ|and|ha|හා|ane|අනේ)\s/i)]
    .map((x) => x.trim()).filter((x) => x.length >= 2);
  const seen = new Map();
  for (const p of [...new Set(parts)]) {
    const top = m.search(p, 1)[0];
    if (!top) continue;
    const need = top.pending ? direct + 0.08 : direct;      // AI-learned (not reviewed) answers need a closer match
    if (top.score >= need && (!seen.has(top.id) || seen.get(top.id).score < top.score)) seen.set(top.id, top);
  }
  let hits = [...seen.values()].sort((a, b) => b.score - a.score).map((h) => ({ ...h, entry: entryOf(h.id) })).filter((h) => h.entry);
  if (hits.length > 1) hits = hits.filter((h) => h.entry.tag !== 'intro');   // "hi, fee kiyada" -> just the price
  return hits.slice(0, 2);
}

const defaultStore = {
  findLeadByPhone: (phone, test = false) => Lead.findOne({ phone, test }),
  createLead: (data) => Lead.create(data),
  addDuplicate: (lead, dup) => Lead.updateOne({ _id: lead._id }, { $push: { duplicates: dup } }),
  askAI,
  hasTrainers: hasActiveTrainers,
  openTask: async (contactId) => { const { openTaskFor } = await import('./trainers.js'); return openTaskFor(contactId); },
  saveAIAnswer: async (question, answer) => {
    await Knowledge.create({ questions: [question], answer, source: 'ai', status: 'pending' });
    await retrain();
  },
};

/**
 * Decide the reply for one customer message. Changes `contact` (plain object or mongoose doc) in place.
 * Returns { reply: string|null, meta }.
 */
export async function respond({ contact, text, settings, history = [], store = defaultStore, m = matcher, entryOf = getEntry }) {
  const s = settings;
  const msg = s.messages;
  const F = (t, extra) => fill(t, s, extra);
  const t = String(text || '').trim();
  const meta = { source: 'none', score: 0, kb: null, tokens: 0, ignored: false, unanswered: false };
  if (!t) return { reply: null, meta: { ...meta, ignored: true } };
  contact.pending = contact.pending || { name: '', phone: '' };

  const done = (reply, extra = {}) => {
    if (reply) contact.botReplies = (contact.botReplies || 0) + 1;
    return { reply, meta: { ...meta, ...extra } };
  };

  // ---------- 1. Lead capture (name + phone, duplicates) ----------
  const saveLead = async (phone, name) => {
    const existing = await store.findLeadByPhone(phone, !!contact.test);
    const resetFlow = () => { contact.state = 'done'; contact.askedDetails = false; contact.pending = { name: '', phone: '' }; };
    if (existing) {
      if (String(existing.contact || '') !== String(contact._id || '')) {
        await store.addDuplicate(existing, { contact: contact._id, channel: contact.channel, from: contact.phone || contact.key, name, test: !!contact.test, at: new Date() });
      }
      contact.lead = existing._id;
      resetFlow();
      return done(F(msg.duplicate, { phone: displayPhone(phone), name: existing.name || name }), { source: 'flow', duplicate: true, phone });
    }
    if (!name) {
      contact.pending.phone = phone;
      contact.state = 'awaiting_name';
      return done(F(msg.askName), { source: 'flow' });
    }
    let lead;
    try {
      lead = await store.createLead({ name, phone, contact: contact._id, channel: contact.channel, from: contact.phone || '', test: !!contact.test, shy: contact.flow?.shy || 0, subjects: contact.flow?.subjects || [] });
    } catch (e) {
      if (e?.code === 11000) return saveLead(phone, name);   // created at the same moment by another chat -> duplicate
      throw e;
    }
    contact.lead = lead._id;
    resetFlow();
    return done(F(msg.leadSaved, { name, phone: displayPhone(phone) }), { source: 'flow', leadCreated: true, phone });
  };

  let phone = extractPhones(t)[0] || '';
  const waitingForPhone = contact.state === 'awaiting_phone' || contact.askedDetails;
  if (!phone && waitingForPhone && saysSameNumber(t)) {
    if (contact.phone) phone = contact.phone;
    else return done(F(msg.askPhone, { name: contact.pending.name || '' }), { source: 'flow' });
  }
  if (phone) return saveLead(phone, extractName(t) || contact.pending.name || '');

  const answers = findAnswers(t, s, m, entryOf);
  const strong = answers.length > 0;

  if (contact.state === 'awaiting_name' && (!strong || introducesName(t))) {
    const name = extractName(t);
    if (name) return saveLead(contact.pending.phone, name);
  }
  if (contact.state !== 'done' && !ACK.test(t)) {
    const nameOnly = introducesName(t) || (contact.askedDetails && !strong && !looksRelated(t) && t.split(/\s+/).length <= 4);
    const name = nameOnly ? extractName(t) : '';
    if (name && contact.state !== 'awaiting_name') {
      contact.pending.name = name;
      contact.state = 'awaiting_phone';
      return done(F(msg.askPhone, { name }), { source: 'flow' });
    }
  }

  // ---------- 2. Guided script: shy → subjects → price → program ----------
  const guided = s.bot.guidedFlow !== false;
  if (!contact.flow) contact.flow = { step: 'start', shy: 0, subjects: [] };
  const fl = contact.flow;
  const offerPrice = (subjects) => {
    fl.subjects = subjects;
    fl.step = 'interest';
    return done(F(msg.priceOffer, priceFor(subjects, s.vars)), { source: 'flow' });
  };
  const pitch = () => {
    fl.step = 'pitched';
    let r = F(msg.pitch) + (fl.shy >= 2 ? '\n\n' + F(msg.pitchPass) : '');
    if (!contact.lead) { r += '\n\n' + F(msg.cta); contact.askedDetails = true; contact.lastCtaAt = contact.botReplies || 0; }
    return done(r, { source: 'flow' });
  };
  if (guided) {
    const step = fl.step || 'start';
    if (step === 'interest') {
      if (YES.test(t)) return pitch();
      if (NO.test(t)) { fl.step = 'done'; return done(F(msg.notInterested), { source: 'flow' }); }
    }
    const shy = parseShy(t, step === 'shy');
    const strongOther = answers.some((a) => a.entry.tag !== 'intro');
    if (shy && (step === 'shy' || !strongOther)) {
      fl.shy = shy;
      const subj = parseSubjects(t);
      if (subj.offered.length) return offerPrice(subj.offered);
      if (fl.subjects?.length) return offerPrice(fl.subjects);
      fl.step = 'subjects';
      return done(F(msg.askSubjects), { source: 'flow' });
    }
    const subj = parseSubjects(t);
    if ((subj.offered.length || subj.other.length) && !ABOUT_OTHER.test(t) && (step === 'subjects' || isMostlySubjects(t) || PRICEISH.test(t))) {
      if (!subj.offered.length) { fl.step = 'subjects'; return done(F(msg.subjectsNone), { source: 'flow' }); }
      return offerPrice(subj.offered);
    }
  }

  // ---------- 3. "ok" / "thanks" ----------
  if (ACK.test(t)) {
    if (!contact.lead) {
      contact.askedDetails = true;
      contact.lastCtaAt = contact.botReplies || 0;
      if (contact.state === 'awaiting_name') return done(F(msg.askName), { source: 'flow' });
      if (contact.state === 'awaiting_phone') return done(F(msg.askPhone, { name: contact.pending.name }), { source: 'flow' });
      return done(F(msg.cta), { source: 'flow' });
    }
    return done(F(msg.thanks), { source: 'flow' });
  }

  // ---------- 3. Trained answers (0 tokens) ----------
  let reply = null;
  if (strong) {
    const kbMeta = { source: 'kb', score: +answers[0].score.toFixed(3), kb: answers[0].id, kbIds: answers.map((a) => a.id) };
    const tags = answers.map((a) => a.entry.tag);
    if (guided && tags.includes('intro')) {
      // greeting / "details please" → follow the script
      Object.assign(meta, kbMeta);
      if (!fl.shy) { fl.step = 'shy'; return done(F(answers.find((a) => a.entry.tag === 'intro').entry.answer), kbMeta); }
      if (!fl.subjects?.length) { fl.step = 'subjects'; return done(F(msg.welcome) + '\n' + F(msg.askSubjects), kbMeta); }
      return pitch();
    }
    if (guided && tags.includes('price') && fl.subjects?.length && answers.length === 1) return offerPrice(fl.subjects);   // price for THEIR subjects
    if (guided && tags.some((x) => FLOW_TAGS.includes(x)) && !fl.subjects?.length) fl.step = 'subjects';
    reply = answers.map((a) => F(a.entry.answer)).join('\n\n');
    Object.assign(meta, kbMeta);
  } else {
    // ---------- 4. AI fallback (only when needed) ----------
    const top = m.search(t, 3);
    meta.score = top[0] ? +top[0].score.toFixed(3) : 0;
    const related = looksRelated(t) || meta.score >= (s.bot.relatedScore ?? 0.45);
    const firstMessage = !(contact.botReplies > 0);
    // course question the script can't answer → trainers first (AI later if nobody answers in time)
    if ((related || !s.bot.localGate) && s.trainers?.enabled && (!contact.test || s.trainers.sendTests) && await store.hasTrainers?.()) {
      // already waiting for a trainer → add this message to the same question, don't repeat the "sent to teachers" message
      if (contact._id && await store.openTask?.(contact._id)) return { reply: null, meta: { ...meta, source: 'none', unanswered: true, toTrainer: true } };
      return done(F(msg.hold), { ...meta, source: 'none', unanswered: true, toTrainer: true });
    }
    if (aiAvailable(s) && (related || firstMessage || !s.bot.localGate)) {
      const hints = top.filter((x) => x.score >= s.bot.contextScore).map((x) => ({ q: x.q, a: F(entryOf(x.id)?.answer || '') })).filter((x) => x.a);
      try {
        const ai = await store.askAI({ message: t, history, hints, settings: s });
        meta.tokens = ai.tokens || 0;
        if (!ai.related) return { reply: null, meta: { ...meta, source: 'ai', ignored: true } };
        reply = ai.text;
        meta.source = 'ai';
        if (s.ai.autoLearn) await store.saveAIAnswer(t, ai.text).catch(() => {});
      } catch (e) {
        meta.aiError = e.message;
      }
    }
    if (!reply) {
      if (!related) return { reply: null, meta: { ...meta, ignored: true } };
      meta.unanswered = true;
      if (!s.bot.holdWhenUnknown) return { reply: null, meta };
      return done(F(msg.hold), { ...meta, source: 'none' });
    }
  }

  // ---------- 5. Ask for name + phone until we have them ----------
  if (!contact.lead) {
    if (contact.state === 'awaiting_name') reply += '\n\n' + F(msg.askName);
    else if (contact.state === 'awaiting_phone') reply += '\n\n' + F(msg.askPhone, { name: contact.pending.name });
    else if (ASKS_DETAILS.test(reply)) contact.askedDetails = true;
    else if (/[?？]\s*$/.test(reply)) { /* reply already asks something – don't add another question */ }
    else if ((contact.botReplies || 0) - (contact.lastCtaAt ?? -99) >= (s.bot.ctaEvery || 1)) {
      reply += '\n\n' + F(msg.cta);
      contact.lastCtaAt = contact.botReplies || 0;
      contact.askedDetails = true;
    }
  }
  return done(reply);
}

/** Save the message, decide, save the reply. Used by WhatsApp, the public web chat and the admin test chat. */
export async function handleIncoming({ contact, text, kind = 'text', waId = '' }) {
  const s = await getSettings();
  await ensureModelFresh();
  const base = { contact: contact._id, channel: contact.channel, test: contact.test };
  const inMsg = await Message.create({ ...base, dir: 'in', by: 'customer', text, kind, waId });
  contact.lastInAt = new Date();
  contact.lastText = kind === 'text' ? text : `[${kind}]`;
  contact.unread = (contact.unread || 0) + 1;

  const finish = async (reply, meta = {}) => {
    Object.assign(inMsg, { source: meta.source === 'none' ? 'none' : (meta.source || ''), ignored: !!meta.ignored, unanswered: !!meta.unanswered, score: meta.score || 0, kb: meta.kb || null, tokens: meta.tokens || 0 });
    await inMsg.save();
    let outMsg = null;
    if (reply) {
      outMsg = await Message.create({ ...base, dir: 'out', by: 'bot', text: reply, source: meta.source || 'flow', kb: meta.kb || null, score: meta.score || 0, tokens: meta.tokens || 0 });
      contact.lastOutAt = new Date();
      contact.lastText = reply;
      for (const id of meta.kbIds || (meta.kb ? [meta.kb] : [])) markUsed(id);
    }
    await contact.save();
    return { reply, inMsg, outMsg, meta };
  };

  if (contact.paused) {
    if (contact.pausedUntil && contact.pausedUntil < new Date()) { contact.paused = false; contact.pausedUntil = null; }
    else return finish(null, { reason: 'paused' });
  }
  if (!s.botEnabled) return finish(null, { reason: 'bot off' });
  if (kind !== 'text') {
    if (['image', 'document', 'video'].includes(kind)) contact.needsHuman = true;   // e.g. payment slip / form photo
    return finish(s.bot.replyToMedia && kind !== 'sticker' ? fill(s.messages.media, s) : null, { source: 'flow' });
  }
  const hourAgo = new Date(Date.now() - 3600e3);
  const recentReplies = await Message.countDocuments({ contact: contact._id, by: 'bot', createdAt: { $gte: hourAgo } });
  if (recentReplies >= s.bot.maxRepliesPerHour) { contact.needsHuman = true; return finish(null, { reason: 'rate limit' }); }

  const history = (await Message.find({ contact: contact._id, _id: { $ne: inMsg._id }, kind: 'text' }).sort({ createdAt: -1 }).limit(6).lean()).reverse();
  const { reply, meta } = await respond({ contact, text, settings: s, history });
  const out = await finish(reply, meta);
  if (meta.toTrainer) {
    const { createTask } = await import('./trainers.js');
    await createTask({ contact, question: text, inMsg: out.inMsg }).catch((e) => console.error('trainer task:', e.message));
  }
  return out;
}
