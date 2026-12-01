// Web chat: the public chat page (customers) and the admin test chat (same brain, test data kept separate).
import { Router } from 'express';
import Contact from '../models/Contact.js';
import Message from '../models/Message.js';
import Lead from '../models/Lead.js';
import { handleIncoming } from '../engine/bot.js';
import { getSettings } from '../engine/settings.js';
import { requireAdmin, rateLimit, ah } from '../middleware/auth.js';

const clean = (s) => String(s || '').replace(/[^\w-]/g, '').slice(0, 64);
const pub = (m) => ({ id: m._id, dir: m.dir, by: m.by, text: m.text, at: m.createdAt });

async function sessionContact(channel, sessionId) {
  const key = `${channel}:${sessionId}`;
  return Contact.findOneAndUpdate({ key }, { $setOnInsert: { key, channel, test: channel === 'test' } }, { upsert: true, new: true });
}

// ---------- Public web chat ----------
export const publicChat = Router();

publicChat.get('/config', ah(async (req, res) => {
  const s = await getSettings();
  res.json({ enabled: s.publicChatEnabled, title: s.vars.courseName });
}));

publicChat.post('/chat', rateLimit({ max: 20 }), ah(async (req, res) => {
  const s = await getSettings();
  if (!s.publicChatEnabled) return res.status(403).json({ error: 'Chat is closed' });
  const sessionId = clean(req.body.sessionId);
  const text = String(req.body.text || '').trim().slice(0, 1000);
  if (!sessionId || !text) return res.status(400).json({ error: 'sessionId and text are required' });
  const contact = await sessionContact('web', sessionId);
  const r = await handleIncoming({ contact, text });
  res.json({ reply: r.reply, in: pub(r.inMsg), out: r.outMsg ? pub(r.outMsg) : null });
}));

// new messages (e.g. a staff member replied from the admin panel)
publicChat.get('/chat/:sessionId', ah(async (req, res) => {
  const contact = await Contact.findOne({ key: `web:${clean(req.params.sessionId)}` });
  if (!contact) return res.json({ messages: [] });
  const q = { contact: contact._id };
  if (req.query.after) q.createdAt = { $gt: new Date(req.query.after) };
  const msgs = await Message.find(q).sort({ createdAt: 1 }).limit(200).lean();
  res.json({ messages: msgs.map(pub) });
}));

// ---------- Admin test chat ----------
export const testChat = Router();
testChat.use(requireAdmin);

testChat.post('/chat', ah(async (req, res) => {
  const sessionId = clean(req.body.sessionId);
  const text = String(req.body.text || '').trim().slice(0, 2000);
  if (!sessionId || !text) return res.status(400).json({ error: 'sessionId and text are required' });
  const contact = await sessionContact('test', sessionId);
  if (req.body.asPhone !== undefined) contact.phone = String(req.body.asPhone || '').replace(/\D/g, '');   // pretend WhatsApp number
  const r = await handleIncoming({ contact, text });
  res.json({ reply: r.reply, meta: r.meta, in: pub(r.inMsg), out: r.outMsg ? pub(r.outMsg) : null, state: contact.state });
}));

testChat.get('/chat/:sessionId', ah(async (req, res) => {
  const contact = await Contact.findOne({ key: `test:${clean(req.params.sessionId)}` });
  if (!contact) return res.json({ messages: [] });
  const msgs = await Message.find({ contact: contact._id }).sort({ createdAt: 1 }).limit(300).lean();
  res.json({ messages: msgs.map((m) => ({ ...pub(m), source: m.source, kb: m.kb, score: m.score, tokens: m.tokens, wrong: m.wrong, ignored: m.ignored, unanswered: m.unanswered })), state: contact.state });
}));

testChat.post('/reset', ah(async (req, res) => {
  const contact = await Contact.findOne({ key: `test:${clean(req.body.sessionId)}` });
  if (contact) {
    await Message.deleteMany({ contact: contact._id });
    await Lead.deleteMany({ contact: contact._id, test: true });
    await Lead.updateMany({}, { $pull: { duplicates: { contact: contact._id } } });
    await contact.deleteOne();
  }
  res.json({ ok: true });
}));

testChat.post('/clear-all', ah(async (req, res) => {
  const ids = (await Contact.find({ test: true }, { _id: 1 }).lean()).map((c) => c._id);
  await Message.deleteMany({ contact: { $in: ids } });
  await Lead.deleteMany({ test: true });
  await Lead.updateMany({}, { $pull: { duplicates: { test: true } } });
  await Contact.deleteMany({ test: true });
  res.json({ ok: true, removed: ids.length });
}));
