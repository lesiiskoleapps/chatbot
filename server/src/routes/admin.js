import { Router } from 'express';
import mongoose from 'mongoose';
import Contact from '../models/Contact.js';
import Message from '../models/Message.js';
import Lead from '../models/Lead.js';
import Knowledge from '../models/Knowledge.js';
import Report from '../models/Report.js';
import Usage from '../models/Usage.js';
import { requireAdmin, ah } from '../middleware/auth.js';
import { getSettings, updateSettings, fill } from '../engine/settings.js';
import { DEFAULT_SETTINGS } from '../engine/defaults.js';
import { retrain, teach, modelInfo, getEntry, ensureModelFresh } from '../engine/knowledge.js';
import { matcher } from '../engine/matcher.js';
import { findAnswers } from '../engine/bot.js';
import { displayPhone, normalizePhone } from '../engine/leads.js';
import { todayKey, currentModel, listModels, chat, LATEST_MODEL, KNOWN_MODELS } from '../engine/llm.js';
import Trainer from '../models/Trainer.js';
import TrainerTask from '../models/TrainerTask.js';
import { createTask, completeTask, clearTrainerCache, OPEN } from '../engine/trainers.js';
import { resetTrainerCache } from '../engine/bot.js';
import { generateScript, applyScript, saveScript, docxToText, fixSinhala } from '../engine/script.js';
import { SCRIPT_TEXT } from '../engine/defaults.js';
import { config } from '../config.js';
import * as wa from '../whatsapp/control.js';
import { buildReport, periodStats, startOfLocal } from '../reports/build.js';

const r = Router();
r.use(requireAdmin);
const oid = (id) => { if (!mongoose.isValidObjectId(id)) { const e = new Error('Not found'); e.status = 404; throw e; } return id; };
const rx = (q) => new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

// ---------------- Dashboard ----------------
r.get('/dashboard', ah(async (req, res) => {
  const now = new Date();
  const day = await periodStats(startOfLocal(now, 'day'), now);
  const [usage, pendingAI, unanswered, needsHuman, totalLeads, kb, tasksWaiting, trainersActive] = await Promise.all([
    Usage.findOne({ day: todayKey() }).lean(),
    Knowledge.countDocuments({ status: 'pending' }),
    Message.countDocuments({ unanswered: true, resolved: false, test: false }),
    Contact.countDocuments({ needsHuman: true, test: false }),
    Lead.countDocuments({ test: false }),
    Knowledge.countDocuments({ status: 'active' }),
    TrainerTask.countDocuments({ status: { $in: OPEN }, test: false }),
    Trainer.countDocuments({ active: true }),
  ]);
  const s = await getSettings();
  res.json({
    today: { ...day, leads: undefined }, totalLeads, pendingAI, unanswered, needsHuman, kb, tasksWaiting, trainersActive,
    usage: usage || { calls: 0, promptTokens: 0, completionTokens: 0 },
    ai: { keySet: Boolean(config.openaiKey), enabled: s.ai.enabled, model: currentModel(s) },
    model: modelInfo(), wa: await wa.getStatus(), botEnabled: s.botEnabled,
  });
}));

// ---------------- Chats ----------------
r.get('/contacts', ah(async (req, res) => {
  const q = {};
  q.test = req.query.test === '1';
  if (req.query.channel) q.channel = req.query.channel;
  if (req.query.filter === 'needs') q.needsHuman = true;
  if (req.query.filter === 'paused') q.paused = true;
  if (req.query.filter === 'leads') q.lead = { $ne: null };
  if (req.query.filter === 'nolead') q.lead = null;
  if (req.query.q) q.$or = [{ phone: rx(normalizePhone(req.query.q) || req.query.q) }, { pushName: rx(req.query.q) }, { lastText: rx(req.query.q) }];
  const list = await Contact.find(q).sort({ updatedAt: -1 }).limit(Number(req.query.limit) || 100).populate('lead', 'name phone status').lean();
  res.json(list);
}));

r.get('/contacts/:id', ah(async (req, res) => {
  const contact = await Contact.findById(oid(req.params.id)).populate('lead').lean();
  if (!contact) return res.status(404).json({ error: 'Not found' });
  const messages = await Message.find({ contact: contact._id }).sort({ createdAt: -1 }).limit(300).lean();
  await Contact.updateOne({ _id: contact._id }, { $set: { unread: 0 } });
  res.json({ contact, messages: messages.reverse() });
}));

r.post('/contacts/:id/reply', ah(async (req, res) => {
  const contact = await Contact.findById(oid(req.params.id));
  const text = String(req.body.text || '').trim();
  if (!contact || !text) return res.status(400).json({ error: 'Contact and text required' });
  if (contact.channel === 'whatsapp') await wa.sendText(contact.jid || contact.phone, text);
  const msg = await Message.create({ contact: contact._id, channel: contact.channel, test: contact.test, dir: 'out', by: 'admin', text, source: 'manual' });
  const s = await getSettings();
  const mins = Number(s.bot.autoResumeMinutes) || 0;
  if (req.body.pause !== false) Object.assign(contact, { paused: true, pausedUntil: mins ? new Date(Date.now() + mins * 60e3) : null });
  Object.assign(contact, { lastOutAt: new Date(), lastText: text, unread: 0, needsHuman: false });
  await contact.save();
  res.json(msg);
}));

r.post('/contacts/:id/pause', ah(async (req, res) => {
  const paused = req.body.paused !== false;
  await Contact.updateOne({ _id: oid(req.params.id) }, { $set: { paused, pausedUntil: null } });
  res.json({ ok: true, paused });
}));

r.post('/contacts/:id/done', ah(async (req, res) => {
  await Contact.updateOne({ _id: oid(req.params.id) }, { $set: { needsHuman: false, unread: 0 } });
  res.json({ ok: true });
}));

// ---------------- Train from a wrong reply ----------------
// body: { answer, question?, mode: 'new' | 'update', sendToCustomer? }
r.post('/messages/:id/wrong', ah(async (req, res) => {
  const msg = await Message.findById(oid(req.params.id));
  if (!msg || msg.dir !== 'out') return res.status(400).json({ error: 'Pick a bot reply' });
  const answer = String(req.body.answer || '').trim();
  if (!answer) return res.status(400).json({ error: 'Write the correct answer' });
  let question = String(req.body.question || '').trim();
  if (!question) {
    const prev = await Message.findOne({ contact: msg.contact, dir: 'in', createdAt: { $lte: msg.createdAt } }).sort({ createdAt: -1 });
    question = prev?.text || '';
  }
  let entry = msg.kb ? await Knowledge.findById(msg.kb) : null;
  if (entry && (req.body.mode === 'update' || (entry.source === 'ai' && entry.status === 'pending'))) {
    entry.answer = answer;
    entry.status = 'active';
    entry.source = 'trained';
    if (question && !entry.questions.includes(question)) entry.questions.push(question);
    await entry.save();
    await retrain();
  } else {
    entry = await teach({ question, answer });
  }
  msg.wrong = true;
  msg.corrected = answer;
  await msg.save();
  await Message.updateMany({ contact: msg.contact, dir: 'in', unanswered: true, text: question }, { $set: { resolved: true } });
  let sent = null;
  if (req.body.sendToCustomer) {
    const contact = await Contact.findById(msg.contact);
    const s = await getSettings();
    const text = fill(answer, s);
    if (contact.channel === 'whatsapp') await wa.sendText(contact.jid || contact.phone, text);
    sent = await Message.create({ contact: contact._id, channel: contact.channel, test: contact.test, dir: 'out', by: 'admin', text, source: 'manual' });
  }
  res.json({ ok: true, entry, sent });
}));

// ---------------- Leads ----------------
async function leadQuery(req) {
  const q = { test: req.query.test === '1' };
  if (req.query.status) q.status = req.query.status;
  if (req.query.dup === '1') q['duplicates.0'] = { $exists: true };
  if (req.query.q) q.$or = [{ name: rx(req.query.q) }, { phone: rx(normalizePhone(req.query.q) || req.query.q.replace(/^0/, '')) }];
  if (req.query.from || req.query.to) {
    q.createdAt = {};
    if (req.query.from) q.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) q.createdAt.$lte = new Date(req.query.to + 'T23:59:59');
  }
  return q;
}

r.get('/leads', ah(async (req, res) => {
  const leads = await Lead.find(await leadQuery(req)).sort({ createdAt: -1 }).limit(500).lean();
  res.json(leads.map((l) => ({ ...l, phoneDisplay: displayPhone(l.phone), fromDisplay: displayPhone(l.from || '') })));
}));

r.get('/leads.csv', ah(async (req, res) => {
  const leads = await Lead.find(await leadQuery(req)).sort({ createdAt: -1 }).lean();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Date', 'Name', 'Phone', 'Shy', 'Subjects', 'WhatsApp', 'Channel', 'Status', 'Duplicates', 'Note']]
    .concat(leads.map((l) => [new Date(l.createdAt).toLocaleString('en-GB', { timeZone: config.tz }), l.name, displayPhone(l.phone), l.shy || '', (l.subjects || []).join(' / '), displayPhone(l.from || ''), l.channel, l.status, l.duplicates?.length || 0, l.note]));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="alc-leads.csv"');
  res.send('﻿' + rows.map((row) => row.map(esc).join(',')).join('\n'));
}));

r.patch('/leads/:id', ah(async (req, res) => {
  const set = {};
  for (const k of ['name', 'status', 'note']) if (req.body[k] !== undefined) set[k] = req.body[k];
  const lead = await Lead.findByIdAndUpdate(oid(req.params.id), { $set: set }, { new: true, runValidators: true });
  res.json(lead);
}));

r.delete('/leads/:id', ah(async (req, res) => {
  const lead = await Lead.findById(oid(req.params.id));
  if (lead) {
    await Contact.updateMany({ lead: lead._id }, { $set: { lead: null, state: 'chat' } });
    await lead.deleteOne();
  }
  res.json({ ok: true });
}));

r.get('/duplicates', ah(async (req, res) => {
  const rows = await Lead.aggregate([
    { $match: { test: req.query.test === '1' } },
    { $unwind: '$duplicates' },
    { $sort: { 'duplicates.at': -1 } },
    { $limit: 500 },
    { $project: { leadId: '$_id', name: 1, phone: 1, leadAt: '$createdAt', dup: '$duplicates' } },
  ]);
  res.json(rows.map((x) => ({ ...x, phoneDisplay: displayPhone(x.phone), fromDisplay: displayPhone(x.dup.from || '') })));
}));

// ---------------- Training / knowledge ----------------
r.get('/knowledge', ah(async (req, res) => {
  const q = {};
  if (req.query.status) q.status = req.query.status;
  if (req.query.source) q.source = req.query.source;
  if (req.query.q) q.$or = [{ questions: rx(req.query.q) }, { answer: rx(req.query.q) }, { tag: rx(req.query.q) }];
  res.json(await Knowledge.find(q).sort({ status: 1, updatedAt: -1 }).limit(1000).lean());
}));

const cleanQs = (qs) => [...new Set((Array.isArray(qs) ? qs : String(qs || '').split('\n')).map((x) => String(x).trim()).filter(Boolean))];

r.post('/knowledge', ah(async (req, res) => {
  const questions = cleanQs(req.body.questions);
  if (!questions.length || !String(req.body.answer || '').trim()) return res.status(400).json({ error: 'Add at least one question and the answer' });
  const entry = await Knowledge.create({ questions, answer: String(req.body.answer).trim(), tag: req.body.tag || '', source: 'trained', status: 'active' });
  const model = await retrain();
  res.json({ entry, model });
}));

r.put('/knowledge/:id', ah(async (req, res) => {
  const set = {};
  if (req.body.questions !== undefined) set.questions = cleanQs(req.body.questions);
  if (req.body.answer !== undefined) set.answer = String(req.body.answer).trim();
  if (req.body.tag !== undefined) set.tag = req.body.tag;
  if (req.body.status !== undefined) set.status = req.body.status;
  if (set.answer !== undefined || set.questions !== undefined) {
    const cur = await Knowledge.findById(oid(req.params.id)).lean();
    if (cur?.source === 'ai') set.source = 'trained';
  }
  const entry = await Knowledge.findByIdAndUpdate(oid(req.params.id), { $set: set }, { new: true, runValidators: true });
  const model = await retrain();
  res.json({ entry, model });
}));

r.post('/knowledge/:id/approve', ah(async (req, res) => {
  const entry = await Knowledge.findByIdAndUpdate(oid(req.params.id), { $set: { status: 'active', source: 'trained' } }, { new: true });
  const model = await retrain();
  res.json({ entry, model });
}));

r.delete('/knowledge/:id', ah(async (req, res) => {
  await Knowledge.deleteOne({ _id: oid(req.params.id) });
  res.json({ ok: true, model: await retrain() });
}));

r.post('/train', ah(async (req, res) => res.json(await retrain())));

/** What would the bot say? (no AI call, nothing saved) */
r.post('/knowledge/test', ah(async (req, res) => {
  const s = await getSettings();
  await ensureModelFresh();
  const text = String(req.body.text || '');
  const top = matcher.search(text, 5).map((x) => ({ ...x, score: +x.score.toFixed(3), answer: getEntry(x.id)?.answer, tag: getEntry(x.id)?.tag }));
  const answers = findAnswers(text, s);
  res.json({ top, wouldAnswer: answers.length ? answers.map((a) => fill(a.entry.answer, s)).join('\n\n') : null, directScore: s.bot.directScore });
}));

r.get('/knowledge/export', ah(async (req, res) => {
  const all = await Knowledge.find({}, { _id: 0, questions: 1, answer: 1, tag: 1, source: 1, status: 1 }).lean();
  res.setHeader('Content-Disposition', 'attachment; filename="alc-knowledge.json"');
  res.json(all);
}));

r.post('/knowledge/import', ah(async (req, res) => {
  const items = Array.isArray(req.body) ? req.body : req.body.items;
  if (!Array.isArray(items)) return res.status(400).json({ error: 'Send a JSON list' });
  const docs = items.filter((x) => x && x.answer).map((x) => ({ questions: cleanQs(x.questions), answer: String(x.answer), tag: x.tag || '', source: ['script', 'trained', 'ai'].includes(x.source) ? x.source : 'trained', status: ['active', 'pending', 'disabled'].includes(x.status) ? x.status : 'active' }));
  if (req.body.replace) await Knowledge.deleteMany({});
  await Knowledge.insertMany(docs);
  res.json({ added: docs.length, model: await retrain() });
}));

// Questions the bot couldn't answer (and messages it ignored as unrelated)
r.get('/unanswered', ah(async (req, res) => {
  const q = req.query.type === 'ignored' ? { ignored: true, resolved: false } : { unanswered: true, resolved: false };
  if (req.query.test !== 'all') q.test = req.query.test === '1';
  const list = await Message.find(q).sort({ createdAt: -1 }).limit(300).populate('contact', 'phone pushName channel key').lean();
  res.json(list);
}));

r.post('/unanswered/:id/answer', ah(async (req, res) => {
  const msg = await Message.findById(oid(req.params.id));
  const answer = String(req.body.answer || '').trim();
  if (!msg || !answer) return res.status(400).json({ error: 'Answer required' });
  const task = await TrainerTask.findOne({ inMsg: msg._id, status: { $in: [...OPEN, 'expired'] } });
  if (task) {
    // answer goes to the customer through the trainer task (WhatsApp delivery by the worker) + bot learns it
    if (req.body.sendToCustomer) {
      await completeTask(task, { answer, via: 'admin' });
      await Message.updateMany({ dir: 'in', text: msg.text, resolved: false }, { $set: { resolved: true } });
      return res.json({ ok: true, viaTask: task.code });
    }
    task.status = 'cancelled'; task.note = 'answered in admin panel (not sent)'; await task.save();
  }
  const entry = await teach({ question: req.body.question || msg.text, answer, entryId: req.body.entryId || null });
  await Message.updateMany({ dir: 'in', text: msg.text, resolved: false }, { $set: { resolved: true } });
  let sent = null;
  if (req.body.sendToCustomer) {
    const contact = await Contact.findById(msg.contact);
    const s = await getSettings();
    const text = fill(answer, s);
    if (contact.channel === 'whatsapp') await wa.sendText(contact.jid || contact.phone, text);
    sent = await Message.create({ contact: contact._id, channel: contact.channel, test: contact.test, dir: 'out', by: 'admin', text, source: 'manual' });
  }
  res.json({ ok: true, entry, sent });
}));

r.post('/unanswered/:id/trainer', ah(async (req, res) => {
  const msg = await Message.findById(oid(req.params.id));
  if (!msg) return res.status(404).json({ error: 'Not found' });
  if (!await Trainer.exists({ active: true })) return res.status(400).json({ error: 'Add an active trainer first (Trainers page)' });
  const contact = await Contact.findById(msg.contact);
  const { task } = await createTask({ contact, question: msg.text, inMsg: msg });
  res.json({ ok: true, code: task.code });
}));

r.post('/unanswered/:id/dismiss', ah(async (req, res) => {
  await Message.updateOne({ _id: oid(req.params.id) }, { $set: { resolved: true } });
  res.json({ ok: true });
}));

// ---------------- Settings ----------------
r.get('/settings', ah(async (req, res) => res.json({ settings: await getSettings(), defaults: DEFAULT_SETTINGS, aiKeySet: Boolean(config.openaiKey), envModel: config.openaiModel || LATEST_MODEL, latestModel: LATEST_MODEL })));
r.put('/settings', ah(async (req, res) => {
  const body = { ...req.body };
  delete body._id;
  res.json({ settings: await updateSettings(body) });
}));

// ---------------- Trainers ----------------
const trainerChanged = () => { clearTrainerCache(); resetTrainerCache(); };
r.get('/trainers', ah(async (req, res) => {
  const list = await Trainer.find().sort({ createdAt: 1 }).lean();
  const open = await TrainerTask.aggregate([{ $match: { status: 'waiting' } }, { $unwind: '$trainers' }, { $group: { _id: '$trainers', n: { $sum: 1 } } }]);
  const openBy = Object.fromEntries(open.map((x) => [String(x._id), x.n]));
  res.json(list.map((t) => ({ ...t, phoneDisplay: displayPhone(t.phone), waiting: openBy[String(t._id)] || 0 })));
}));
r.post('/trainers', ah(async (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const name = String(req.body.name || '').trim();
  if (!name || !phone) return res.status(400).json({ error: 'Name and a valid Sri Lankan WhatsApp number are required' });
  if (await Trainer.exists({ phone })) return res.status(400).json({ error: 'This number is already a trainer' });
  const t = await Trainer.create({ name, phone, active: req.body.active !== false });
  trainerChanged();
  res.json(t);
}));
r.put('/trainers/:id', ah(async (req, res) => {
  const set = {};
  if (req.body.name !== undefined) set.name = String(req.body.name).trim();
  if (req.body.phone !== undefined) { set.phone = normalizePhone(req.body.phone); if (!set.phone) return res.status(400).json({ error: 'Invalid number' }); }
  if (req.body.active !== undefined) set.active = Boolean(req.body.active);
  const t = await Trainer.findByIdAndUpdate(oid(req.params.id), { $set: set }, { new: true });
  trainerChanged();
  res.json(t);
}));
r.delete('/trainers/:id', ah(async (req, res) => {
  await Trainer.deleteOne({ _id: oid(req.params.id) });
  trainerChanged();
  res.json({ ok: true });
}));

r.get('/tasks', ah(async (req, res) => {
  const q = {};
  if (req.query.status === 'open') q.status = { $in: OPEN };
  else if (req.query.status) q.status = req.query.status;
  if (req.query.test !== 'all') q.test = req.query.test === '1';
  const list = await TrainerTask.find(q).sort({ createdAt: -1 }).limit(300)
    .populate('contact', 'phone pushName channel').populate('answeredBy', 'name').populate('trainers', 'name').lean();
  res.json(list.map((t) => ({ ...t, customer: t.contact?.channel === 'whatsapp' ? displayPhone(t.contact.phone) : t.contact?.channel })));
}));
r.post('/tasks/:id/answer', ah(async (req, res) => {
  const task = await TrainerTask.findById(oid(req.params.id));
  if (!task) return res.status(404).json({ error: 'Not found' });
  await completeTask(task, { answer: req.body.answer, via: 'admin' });
  res.json({ ok: true });
}));
r.post('/tasks/:id/resend', ah(async (req, res) => {
  await TrainerTask.updateOne({ _id: oid(req.params.id), status: { $in: ['waiting', 'expired', 'new'] } }, { $set: { status: 'new', sent: [], deadline: null, note: '', aiNotified: false } });
  res.json({ ok: true });
}));
r.post('/tasks/:id/ai', ah(async (req, res) => {
  await TrainerTask.updateOne({ _id: oid(req.params.id), status: { $in: ['new', 'waiting', 'expired'] } }, { $set: { status: 'waiting', deadline: new Date() } });
  res.json({ ok: true });
}));
r.post('/tasks/:id/cancel', ah(async (req, res) => {
  await TrainerTask.updateOne({ _id: oid(req.params.id), status: { $in: [...OPEN, 'expired'] } }, { $set: { status: 'cancelled' } });
  res.json({ ok: true });
}));

// ---------------- AI models ----------------
r.get('/ai/models', ah(async (req, res) => {
  const s = await getSettings();
  const list = await listModels();
  res.json({ ...list, latest: LATEST_MODEL, current: currentModel(s), known: KNOWN_MODELS, keySet: Boolean(config.openaiKey) });
}));
r.post('/ai/test', ah(async (req, res) => {
  if (!config.openaiKey) return res.status(400).json({ error: 'Add OPENAI_API_KEY first' });
  const s = await getSettings();
  const model = req.body.model || currentModel(s);
  const started = Date.now();
  const out = await chat({ model, maxTokens: s.ai.maxTokens || 500, effort: req.body.effort ?? s.ai.reasoningEffort,
    messages: [{ role: 'system', content: 'Reply in Sinhala, one short sentence.' }, { role: 'user', content: 'A/L Commerce පන්ති ගැන කියන්න' }] });
  res.json({ model, reply: out.text, tokens: out.pt + out.ct, ms: Date.now() - started });
}));

// ---------------- Script editor ----------------
r.get('/script', ah(async (req, res) => {
  const s = await getSettings();
  res.json({ ...s.script, text: s.script.text || SCRIPT_TEXT, aiReady: Boolean(config.openaiKey && s.ai.enabled), counts: {
    script: await Knowledge.countDocuments({ source: 'script' }), trained: await Knowledge.countDocuments({ source: 'trained' }) } });
}));
r.post('/script/docx', ah(async (req, res) => {
  if (!req.body.base64) return res.status(400).json({ error: 'No file' });
  res.json({ text: fixSinhala(await docxToText(req.body.base64)) });
}));
r.post('/script/fix', ah(async (req, res) => res.json({ text: fixSinhala(req.body.text || '') })));
r.post('/script/preview', ah(async (req, res) => res.json(await generateScript(String(req.body.text || ''), req.body.mode || 'quick'))));
r.post('/script/apply', ah(async (req, res) => res.json(await applyScript(req.body))));
r.put('/script', ah(async (req, res) => res.json(await saveScript({ text: String(req.body.text || ''), autoApply: req.body.autoApply, mode: req.body.mode }))));

// ---------------- WhatsApp ----------------
r.get('/wa/status', ah(async (req, res) => res.json(await wa.getStatus())));
r.post('/wa/start', ah(async (req, res) => res.json(await wa.startWhatsApp())));
r.post('/wa/stop', ah(async (req, res) => res.json(await wa.stopWhatsApp())));
r.post('/wa/pair', ah(async (req, res) => res.json(await wa.pairWhatsApp(req.body.phone))));
r.post('/wa/reconnect', ah(async (req, res) => res.json(await wa.reconnectWhatsApp())));
r.post('/wa/version', ah(async (req, res) => res.json(await wa.setWaVersion(req.body.version))));
r.post('/wa/logout', ah(async (req, res) => res.json(await wa.logoutWhatsApp())));
r.get('/wa/groups', ah(async (req, res) => res.json(await wa.listGroups())));
r.post('/wa/send-test', ah(async (req, res) => {
  const to = String(req.body.to || '');
  await wa.sendText(to.includes('@') ? to : normalizePhone(to), String(req.body.text || '✅ Test message from Lesi Iskole A/L Commerce bot'));
  res.json({ ok: true });
}));

// ---------------- Reports ----------------
r.get('/reports', ah(async (req, res) => res.json(await Report.find().sort({ createdAt: -1 }).limit(50).lean())));
r.get('/reports/preview', ah(async (req, res) => {
  const s = await getSettings();
  const now = new Date();
  const to = req.query.current === '1' ? now : startOfLocal(now, 'hour');
  res.json(await buildReport(to, { includeLeadList: s.report.includeLeadList }));
}));
r.post('/reports/send', ah(async (req, res) => res.json(await wa.sendReportNow(Boolean(req.body.current)))));

export default r;
