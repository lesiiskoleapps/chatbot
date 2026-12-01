// Scenario tests for the trainer flow (no MongoDB / WhatsApp / OpenAI needed). Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { mockModel } from './memdb.js';
import Trainer from '../src/models/Trainer.js';
import TrainerTask from '../src/models/TrainerTask.js';
import Contact from '../src/models/Contact.js';
import Message from '../src/models/Message.js';
import Knowledge from '../src/models/Knowledge.js';
import Setting from '../src/models/Setting.js';
import Usage from '../src/models/Usage.js';
import { config } from '../src/config.js';

let db;
let sent;          // every WhatsApp message the bot sent: { to, text }
let aiCalls;
const send = async (to, text) => { sent.push({ to: String(to), text }); return { id: 'wa' + sent.length }; };

const T = await import('../src/engine/trainers.js');
const { replaceSettings, deepMerge } = await import('../src/engine/settings.js');
const { DEFAULT_SETTINGS } = await import('../src/engine/defaults.js');

beforeEach(async () => {
  db = {
    trainers: mockModel(Trainer), tasks: mockModel(TrainerTask), contacts: mockModel(Contact),
    messages: mockModel(Message), kb: mockModel(Knowledge), settings: mockModel(Setting), usage: mockModel(Usage),
  };
  sent = [];
  aiCalls = 0;
  config.openaiKey = 'test-key';
  // fake OpenAI
  globalThis.fetch = async () => {
    aiCalls++;
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'AI: දැනට 2027 batch එකට පන්ති තියෙනවා 🙂' }, finish_reason: 'stop' }], usage: { prompt_tokens: 300, completion_tokens: 40 } }) };
  };
  await Trainer.create({ name: 'Madhava sir', phone: '94771112233', active: true });
  await Trainer.create({ name: 'Deepthi sir', phone: '94714445566', active: true });
  T.clearTrainerCache();
});

async function customerAsks(question, contactId) {
  let contact = contactId ? await Contact.findById(contactId) : null;
  if (!contact) contact = await Contact.create({ key: 'wa:94770000001', channel: 'whatsapp', phone: '94770000001', jid: '94770000001@s.whatsapp.net' });
  const inMsg = await Message.create({ contact: contact._id, channel: 'whatsapp', dir: 'in', by: 'customer', text: question, unanswered: true });
  return { contact, ...(await T.createTask({ contact, question, inMsg })) };
}
const expire = () => TrainerTask.updateMany({ status: 'waiting' }, { $set: { deadline: new Date(Date.now() - 1000) } });
const settingsMode = (mode, extra = {}) => replaceSettings(deepMerge(DEFAULT_SETTINGS, { trainers: { enabled: true, mode, waitMinutes: 10, aiAfterWait: true, notifyOnAi: true, ...extra } }));

test('BUG FIX: trainer does not reply → AI answers ONCE, trainer told ONCE (no endless repeat)', async () => {
  await settingsMode('all');
  await customerAsks('A/L exam eka 2027 da?');
  await T.trainerCycle({ send, connected: true });
  assert.equal(sent.length, 2, 'question sent to both trainers once');
  await expire();
  for (let i = 0; i < 6; i++) await T.trainerCycle({ send, connected: true });   // many worker cycles (30 s)
  const aiToTrainers = sent.filter((m) => m.text.includes('AI මෙහෙම'));
  const toCustomer = sent.filter((m) => m.to.startsWith('94770000001'));
  assert.equal(aiCalls, 1, 'AI called once');
  assert.equal(aiToTrainers.length, 2, 'each trainer gets the AI answer exactly once');
  assert.equal(toCustomer.length, 1, 'customer gets the AI answer exactly once');
  const task = await TrainerTask.findOne({});
  assert.equal(task.status, 'ai');
  assert.equal(task.aiNotified, true);
});

test('trainer replies in time → customer gets the trainer answer once, bot learns it, no AI', async () => {
  await settingsMode('round_robin');
  await customerAsks('Tamil students lata puluwanda?');
  await T.trainerCycle({ send, connected: true });
  assert.equal(sent.length, 1, 'round robin → one trainer');
  const trainer = await Trainer.findOne({ phone: sent[0].to });
  const reply = await T.handleTrainerMessage({ trainer, text: 'දැනට සිංහල මාධ්‍යයෙන් විතරයි 🙏', quotedId: 'wa1', msgId: 'TR1' });
  assert.match(reply, /✅/);
  const again = await T.handleTrainerMessage({ trainer, text: 'දැනට සිංහල මාධ්‍යයෙන් විතරයි 🙏', quotedId: 'wa1', msgId: 'TR1' });
  assert.equal(again, null, 'same WhatsApp message twice → ignored');
  await expire();
  for (let i = 0; i < 4; i++) await T.trainerCycle({ send, connected: true });
  assert.equal(aiCalls, 0, 'no AI after a trainer answer');
  assert.equal(sent.filter((m) => m.to.startsWith('94770000001')).length, 1, 'customer gets it once');
  assert.ok(await Knowledge.exists({ source: 'trained', answer: 'දැනට සිංහල මාධ්‍යයෙන් විතරයි 🙏' }), 'bot learned it');
});

test('customer sends 3 unscripted messages → ONE task, one AI answer (not three)', async () => {
  await settingsMode('round_robin');
  const first = await customerAsks('exam eka 2027 da?');
  await T.trainerCycle({ send, connected: true });
  const b = await customerAsks('class eka physical da?', first.contact._id);
  const c = await customerAsks('certificate ekak denawada?', first.contact._id);
  assert.ok(b.merged && c.merged);
  assert.equal(await TrainerTask.countDocuments({}), 1);
  await T.trainerCycle({ send, connected: true });
  assert.equal(sent.filter((m) => m.text.startsWith('➕')).length, 1, 'follow-up questions sent to the trainer once');
  await expire();
  for (let i = 0; i < 4; i++) await T.trainerCycle({ send, connected: true });
  assert.equal(aiCalls, 1, 'one AI call for all three messages');
});

test('trainer corrects the AI answer → corrected answer sent once', async () => {
  await settingsMode('round_robin');
  await customerAsks('exam eka 2027 da?');
  await T.trainerCycle({ send, connected: true });
  await expire();
  await T.trainerCycle({ send, connected: true });
  const aiNote = sent.find((m) => m.text.includes('AI මෙහෙම'));
  const trainer = await Trainer.findOne({ phone: aiNote.to });
  await T.handleTrainerMessage({ trainer, text: 'ඔව්, 2027 batch එකටත් පුළුවන්.', quotedId: 'wa' + (sent.indexOf(aiNote) + 1), msgId: 'TR9' });
  for (let i = 0; i < 4; i++) await T.trainerCycle({ send, connected: true });
  const toCustomer = sent.filter((m) => m.to.startsWith('94770000001'));
  assert.equal(toCustomer.length, 2, 'AI answer + trainer correction, each once');
  assert.match(toCustomer[1].text, /2027 batch එකටත්/);
  assert.equal(await Knowledge.countDocuments({ source: 'ai', status: 'pending' }), 0, 'wrong AI guess removed');
});

test('WhatsApp offline: AI still answers once after the wait; nothing sent twice later', async () => {
  await settingsMode('round_robin', { waitMinutes: 0 });
  await customerAsks('exam eka 2027 da?');
  for (let i = 0; i < 3; i++) await T.trainerCycle({ send, connected: false });
  assert.equal(aiCalls, 1);
  for (let i = 0; i < 3; i++) await T.trainerCycle({ send, connected: true });   // WhatsApp back
  assert.equal(sent.filter((m) => m.to.startsWith('94770000001')).length, 1, 'answer delivered once when back online');
});

test('helper: each trainer once even if listed many times', () => {
  const a = new mongoose.Types.ObjectId(); const b = new mongoose.Types.ObjectId();
  assert.equal(T.uniqueTrainerIds([{ trainer: a }, { trainer: a }, { trainer: b }, { trainer: a }]).length, 2);
});
