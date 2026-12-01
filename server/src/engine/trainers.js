// Trainers: course questions the script can't answer go to a trainer's WhatsApp.
// Trainer replies → answer goes to the customer + the bot learns it. No reply in time → AI answers ONCE (low tokens).
//
// Every step is "exactly once":
//   new ──lock──▶ sending ──▶ waiting ──(trainer reply)──▶ answered
//                               └──(wait over)──lock──▶ processing ──▶ ai | expired
//   delivery to the customer: delivering lock → delivered
// Locks left behind by a crashed worker are released after 5 minutes.
import crypto from 'node:crypto';
import Trainer from '../models/Trainer.js';
import TrainerTask from '../models/TrainerTask.js';
import Contact from '../models/Contact.js';
import Message from '../models/Message.js';
import Knowledge from '../models/Knowledge.js';
import { getSettings, fill } from './settings.js';
import { teach, retrain, getEntry } from './knowledge.js';
import { matcher } from './matcher.js';
import { aiAvailable, askAI } from './llm.js';
import { displayPhone, normalizePhone } from './leads.js';

export const OPEN = ['new', 'sending', 'waiting', 'processing'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(4), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');

/** The customer's open question (if any). */
export function openTaskFor(contactId) {
  return TrainerTask.findOne({ contact: contactId, status: { $in: OPEN } }).sort({ createdAt: -1 });
}

/**
 * New unscripted question. If this customer already has an open question, the new message is ADDED to it
 * (one trainer message + one AI answer per customer, not one per message).
 */
export async function createTask({ contact, question, inMsg }) {
  question = String(question || '').trim();
  const open = await openTaskFor(contact._id);
  if (open) {
    const all = [open.question, ...open.updates.map((u) => u.text)];
    if (!all.includes(question)) {
      open.updates.push({ text: question, sent: open.status === 'new' });   // not sent yet → goes with the first message
      if (open.status === 'new') open.question = `${open.question}\n${question}`;
      await open.save();
    }
    return { task: open, merged: true };
  }
  const task = await TrainerTask.create({ code: newCode(), contact: contact._id, question, inMsg: inMsg?._id, test: !!contact.test, status: 'new' });
  return { task, merged: false };
}

/** Which trainer(s) get the next question. */
export async function pickTrainers(settings) {
  const active = await Trainer.find({ active: true }).sort({ lastAssignedAt: 1, createdAt: 1 });
  if (!active.length) return [];
  const chosen = settings.trainers.mode === 'all' ? active : [active[0]];
  await Trainer.updateMany({ _id: { $in: chosen.map((t) => t._id) } }, { $set: { lastAssignedAt: new Date() } });
  return chosen;
}

function customerLabel(contact) {
  if (!contact) return 'Customer';
  if (contact.channel === 'whatsapp') return `${contact.pushName ? contact.pushName + ' – ' : ''}${displayPhone(contact.phone) || 'WhatsApp'}`;
  return contact.channel === 'web' ? 'Web chat' : '🧪 TEST chat';
}

export function questionText(task, contact, settings) {
  const wait = Number(settings.trainers.waitMinutes) || 0;
  return [
    `🧑‍🏫 *ප්‍රශ්නය #${task.code}*${task.test ? '  (🧪 TEST)' : ''}`,
    `👤 ${customerLabel(contact)}`,
    '',
    `“${task.question}”`,
    '',
    `↩️ මෙම පණිවිඩයට *Reply* කරලා පිළිතුර එවන්න (නැත්නම් #${task.code} ලියලා පිළිතුර).`,
    wait && settings.trainers.aiAfterWait ? `⏱ මිනිත්තු ${wait}ක් ඇතුළත පිළිතුරක් නැත්නම් AI එක් වරක් පිළිතුරු දෙයි.` : '',
  ].filter((x) => x !== '').join('\n');
}

/** Each trainer once (the "sent" list has one row per message, so a trainer can appear many times). */
export function uniqueTrainerIds(sent = []) {
  return [...new Set(sent.map((x) => String(x.trainer || '')).filter(Boolean))];
}

/**
 * Save the answer for a task: message to the customer (WhatsApp delivery is done by the worker),
 * close the unanswered question and teach the bot.
 */
export async function completeTask(task, { answer, trainer = null, via = 'trainer', tokens = 0 }) {
  const s = await getSettings();
  answer = String(answer || '').trim();
  if (!answer) throw new Error('Empty answer');
  const contact = await Contact.findById(task.contact);
  if (!contact) throw new Error('Customer chat not found');
  const text = fill(answer, s);
  const by = via === 'ai' ? 'bot' : via === 'admin' ? 'admin' : 'trainer';
  await Message.create({ contact: contact._id, channel: contact.channel, test: contact.test, dir: 'out', by, text, source: via === 'ai' ? 'ai' : via === 'admin' ? 'manual' : 'trainer', tokens });
  contact.lastOutAt = new Date();
  contact.lastText = text;
  await contact.save();
  await Message.updateMany({ contact: contact._id, dir: 'in', unanswered: true, resolved: false }, { $set: { resolved: true } });

  const questions = [task.question, ...(task.updates || []).map((u) => u.text)];
  if (via === 'ai') {
    if (s.ai.autoLearn) { await Knowledge.create({ questions: [task.question], answer, source: 'ai', status: 'pending' }); await retrain(); }
  } else {
    // a trainer/admin answer replaces an earlier AI guess for this question
    await Knowledge.deleteMany({ source: 'ai', status: 'pending', questions: { $in: questions } });
    await teach({ question: task.question, answer });
  }
  Object.assign(task, {
    status: via === 'ai' ? 'ai' : 'answered', answer, answeredVia: via, answeredBy: trainer?._id || null,
    answeredAt: new Date(), tokens: (task.tokens || 0) + tokens, delivered: contact.channel !== 'whatsapp', delivering: false,
  });
  await task.save();
  if (trainer) await Trainer.updateOne({ _id: trainer._id }, { $inc: { answered: 1 } });
  return { task, contact, text };
}

// ---------------- trainer replies (WhatsApp worker) ----------------
let trainerCache = { at: 0, byPhone: new Map() };
export async function trainerByPhone(number) {
  if (Date.now() - trainerCache.at > 20000) {
    const all = await Trainer.find().lean();
    trainerCache = { at: Date.now(), byPhone: new Map(all.map((t) => [t.phone, t])) };
  }
  return trainerCache.byPhone.get(normalizePhone(number) || number) || null;
}
export function clearTrainerCache() { trainerCache.at = 0; }

/** A message from a trainer's number. Returns the text to reply to the trainer (or null = say nothing). */
export async function handleTrainerMessage({ trainer, text, quotedId, msgId = '' }) {
  let task = null;
  let answer = String(text || '').trim();
  const m = answer.match(/#([A-Z2-9]{4})\b/i);
  if (quotedId) task = await TrainerTask.findOne({ 'sent.msgId': quotedId });
  if (!task && m) task = await TrainerTask.findOne({ code: m[1].toUpperCase() }).sort({ createdAt: -1 });
  if (m) answer = answer.replace(m[0], '').replace(/^[\s:–-]+/, '').trim();
  if (!task) {
    const open = await TrainerTask.countDocuments({ status: { $in: OPEN } });
    return `ℹ️ පිළිතුර යවන්න ප්‍රශ්න පණිවිඩයට *Reply* කරන්න (නැත්නම් #CODE ලියන්න).${open ? `\nදැනට පිළිතුරු නැති ප්‍රශ්න: ${open}` : ''}`;
  }
  if (msgId && task.replyIds.includes(msgId)) return null;   // same WhatsApp message delivered twice → ignore
  if (!answer) return `#${task.code} – පිළිතුර ලියලා එවන්න 🙏`;
  if (task.status === 'cancelled') return `#${task.code} cancel කරලා තියෙන්නේ.`;
  if (task.status === 'answered' && String(task.answeredBy || '') !== String(trainer._id)) return `✅ #${task.code} ට දැනටමත් පිළිතුරු දීලා තියෙනවා. ස්තුතියි 🙏`;
  if (['answered', 'ai'].includes(task.status) && task.answer.trim() === answer) return null;   // same answer again
  if (task.status === 'processing') {
    // AI is answering right now → take the lock back so the AI result is thrown away
    const got = await TrainerTask.findOneAndUpdate({ _id: task._id, status: 'processing' }, { $set: { status: 'waiting' } }, { new: true });
    if (got) task = got;
  }
  const wasAi = task.status === 'ai';
  if (msgId) task.replyIds.push(msgId);
  await completeTask(task, { answer, trainer, via: 'trainer' });
  return wasAi
    ? `✅ #${task.code} – ඔබේ නිවැරදි පිළිතුර පාරිභෝගිකයාට යැව්වා, bot එකත් ඉගෙන ගත්තා 🧠`
    : `✅ #${task.code} – පිළිතුර පාරිභෝගිකයාට යැව්වා, bot එක ඉගෙන ගත්තා 🧠 ස්තුතියි!`;
}

// ---------------- worker cycle ----------------
/** Lock one task: returns it only if this worker won the lock. */
const lock = (filter, set) => TrainerTask.findOneAndUpdate(filter, { $set: set }, { sort: { createdAt: 1 }, new: true });

/** Tell the trainer(s) ONCE what the AI answered (they can reply to correct it). */
export async function notifyTrainersOfAi(task, aiText, send) {
  if (task.aiNotified) return 0;
  task.aiNotified = true;                            // set first → never sent twice, even if a send fails
  await task.save();
  const ids = uniqueTrainerIds(task.sent);           // snapshot – we add to task.sent below
  const added = [];
  for (const id of ids) {
    const t = await Trainer.findById(id).lean();
    if (!t) continue;
    try {
      const r = await send(t.phone, `🤖 *#${task.code}* – පිළිතුරක් නොලැබුණු නිසා AI මෙහෙම පිළිතුරු දුන්නා:\n\n${aiText}\n\n✏️ වැරදි නම් මෙම පණිවිඩයට Reply කරලා නිවැරදි පිළිතුර එවන්න.`);
      if (r?.id) added.push({ trainer: t._id, msgId: r.id });
    } catch { /* ignore */ }
  }
  if (added.length) await TrainerTask.updateOne({ _id: task._id }, { $push: { sent: { $each: added } } });
  return ids.length;
}

export async function trainerCycle({ send, connected }) {
  const s = await getSettings();
  const waitMs = (Number(s.trainers.waitMinutes) || 0) * 60e3;
  const fiveMinAgo = new Date(Date.now() - 5 * 60e3);

  // 0. release locks left by a crashed / restarted worker
  await TrainerTask.updateMany({ status: 'sending', updatedAt: { $lt: fiveMinAgo } }, { $set: { status: 'new' } });
  await TrainerTask.updateMany({ status: 'processing', updatedAt: { $lt: fiveMinAgo } }, { $set: { status: 'waiting' } });
  await TrainerTask.updateMany({ delivering: true, updatedAt: { $lt: fiveMinAgo } }, { $set: { delivering: false } });

  // 1. new questions → trainers (each question sent once)
  for (let i = 0; i < 20; i++) {
    if (!connected) {
      // no WhatsApp: after the wait, let the AI (step 2) answer
      await TrainerTask.updateMany({ status: 'new', createdAt: { $lt: new Date(Date.now() - waitMs) } }, { $set: { status: 'waiting', deadline: new Date() } });
      break;
    }
    const task = await lock({ status: 'new' }, { status: 'sending' });
    if (!task) break;
    const contact = await Contact.findById(task.contact).lean();
    const trainers = contact ? await pickTrainers(s) : [];
    const sent = [];
    for (const t of trainers) {
      try {
        const r = await send(t.phone, questionText(task, contact, s));
        sent.push({ trainer: t._id, msgId: r?.id || '' });
      } catch (e) { task.note = `send to ${t.name}: ${e.message}`; }
    }
    task.trainers = trainers.map((t) => t._id);
    task.sent.push(...sent);
    task.updates.forEach((u) => { u.sent = true; });
    task.status = 'waiting';
    task.deadline = new Date(Date.now() + (sent.length ? waitMs : 0));
    await task.save();
  }

  // 1b. more questions from the same customer while waiting → add to the trainer's chat (no new task, no new AI call)
  if (connected) {
    const withUpdates = await TrainerTask.find({ status: 'waiting', 'updates.sent': false }).limit(20);
    for (const task of withUpdates) {
      const fresh = task.updates.filter((u) => !u.sent);
      fresh.forEach((u) => { u.sent = true; });
      await task.save();                              // mark first → never sent twice
      const added = [];
      for (const id of uniqueTrainerIds(task.sent)) {
        const t = await Trainer.findById(id).lean();
        if (!t) continue;
        try {
          const r = await send(t.phone, `➕ *#${task.code}* – එකම පාරිභෝගිකයාගෙන් තව ප්‍රශ්නයක්:\n“${fresh.map((u) => u.text).join('\n')}”\n\n↩️ Reply කරලා පිළිතුර එවන්න.`);
          if (r?.id) added.push({ trainer: t._id, msgId: r.id });
        } catch { /* ignore */ }
      }
      if (added.length) await TrainerTask.updateOne({ _id: task._id }, { $push: { sent: { $each: added } } });
    }
  }

  // 2. nobody answered in time → AI answers ONCE (or the question stays in Unanswered)
  for (let i = 0; i < 10; i++) {
    const task = await lock({ status: 'waiting', deadline: { $lte: new Date() } }, { status: 'processing' });
    if (!task) break;
    if (!s.trainers.aiAfterWait || !aiAvailable(s)) {
      await TrainerTask.updateOne({ _id: task._id, status: 'processing' }, { $set: { status: 'expired', note: 'no trainer answer, AI off' } });
      continue;
    }
    try {
      const fullQuestion = [task.question, ...task.updates.map((u) => u.text)].join('\n');
      const history = (await Message.find({ contact: task.contact, kind: 'text' }).sort({ createdAt: -1 }).limit(6).lean()).reverse();
      const hints = matcher.search(fullQuestion, 3).filter((x) => x.score >= s.bot.contextScore)
        .map((x) => ({ q: x.q, a: fill(getEntry(x.id)?.answer || '', s) })).filter((x) => x.a);
      const ai = await askAI({ message: fullQuestion, history, hints, settings: s });
      // a trainer may have answered while the AI was thinking → keep the trainer's answer
      const still = await TrainerTask.findOne({ _id: task._id, status: 'processing' });
      if (!still) continue;
      if (!ai.text) { Object.assign(still, { status: 'expired', tokens: ai.tokens || 0, note: 'AI: not about the course' }); await still.save(); continue; }
      await completeTask(still, { answer: ai.text, via: 'ai', tokens: ai.tokens || 0 });
      if (s.trainers.notifyOnAi && connected) await notifyTrainersOfAi(still, ai.text, send);
    } catch (e) {
      await TrainerTask.updateOne({ _id: task._id, status: 'processing' }, { $set: { status: 'expired', note: 'AI error: ' + e.message } });
    }
  }

  // 3. deliver answers to WhatsApp customers (each answer once)
  if (connected) {
    for (let i = 0; i < 20; i++) {
      const task = await lock({ status: { $in: ['answered', 'ai'] }, delivered: false, delivering: false, deliverTries: { $lt: 5 } }, { delivering: true });
      if (!task) break;
      const contact = await Contact.findById(task.contact).lean();
      if (!contact || contact.channel !== 'whatsapp') { await TrainerTask.updateOne({ _id: task._id }, { $set: { delivered: true, delivering: false } }); continue; }
      try {
        await send(contact.jid || contact.phone, fill(task.answer, s));
        await TrainerTask.updateOne({ _id: task._id, answer: task.answer }, { $set: { delivered: true, delivering: false } });
        await TrainerTask.updateOne({ _id: task._id }, { $set: { delivering: false } });   // answer changed meanwhile → next cycle sends the new one
      } catch (e) {
        await TrainerTask.updateOne({ _id: task._id }, { $set: { delivering: false, note: 'deliver: ' + e.message }, $inc: { deliverTries: 1 } });
      }
    }
  }
}
