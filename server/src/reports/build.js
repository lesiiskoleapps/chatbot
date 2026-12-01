// Report numbers + text (database only – used by the admin panel and the WhatsApp worker).
import { config } from '../config.js';
import Contact from '../models/Contact.js';
import Message from '../models/Message.js';
import Lead from '../models/Lead.js';
import TrainerTask from '../models/TrainerTask.js';
import Usage from '../models/Usage.js';
import { displayPhone } from '../engine/leads.js';
import { todayKey } from '../engine/llm.js';

function tzOffsetMs(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: config.tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(date).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(date.getTime() / 1000) * 1000;
}
/** Start of the local hour / day containing `date`, as a real Date. */
export function startOfLocal(date, unit) {
  const off = tzOffsetMs(date);
  const size = unit === 'day' ? 86400e3 : 3600e3;
  return new Date(Math.floor((date.getTime() + off) / size) * size - off);
}
export function localParts(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: config.tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).formatToParts(date).map((x) => [x.type, x.value]));
  return { hour: +p.hour, minute: +p.minute };
}
const fmtTime = (d) => d.toLocaleTimeString('en-US', { timeZone: config.tz, hour: 'numeric', minute: '2-digit' });
const fmtDay = (d) => d.toLocaleDateString('en-GB', { timeZone: config.tz, day: 'numeric', month: 'short' });

/** Numbers for a period (test chats are never counted). */
export async function periodStats(from, to) {
  const range = { $gte: from, $lt: to };
  const [newChats, msgsIn, botReplies, staffReplies, leads, unanswered, ignored, dupAgg] = await Promise.all([
    Contact.countDocuments({ test: false, createdAt: range }),
    Message.countDocuments({ test: false, dir: 'in', createdAt: range }),
    Message.countDocuments({ test: false, by: 'bot', createdAt: range }),
    Message.countDocuments({ test: false, by: 'admin', createdAt: range }),
    Lead.find({ test: false, createdAt: range }).sort({ createdAt: 1 }).lean(),
    Message.countDocuments({ test: false, unanswered: true, createdAt: range }),
    Message.countDocuments({ test: false, ignored: true, createdAt: range }),
    Lead.aggregate([{ $unwind: '$duplicates' }, { $match: { 'duplicates.at': range, 'duplicates.test': { $ne: true } } }, { $count: 'n' }]),
  ]);
  const [toTrainers, byTrainer, byAi] = await Promise.all([
    TrainerTask.countDocuments({ test: false, createdAt: range }),
    TrainerTask.countDocuments({ test: false, answeredAt: range, answeredVia: { $in: ['trainer', 'admin'] } }),
    TrainerTask.countDocuments({ test: false, answeredAt: range, answeredVia: 'ai' }),
  ]);
  return { newChats, msgsIn, botReplies, staffReplies, leads, leadCount: leads.length, unanswered, ignored, duplicates: dupAgg[0]?.n || 0, toTrainers, byTrainer, byAi };
}

export async function buildReport(to = startOfLocal(new Date(), 'hour'), { includeLeadList = true } = {}) {
  const from = new Date(to.getTime() - 3600e3);
  const dayStart = startOfLocal(new Date(to.getTime() - 1000), 'day');
  const [h, d, usage, waiting] = await Promise.all([
    periodStats(from, to),
    periodStats(dayStart, to),
    Usage.findOne({ day: todayKey(from) }).lean(),
    Contact.countDocuments({ test: false, needsHuman: true }),
  ]);
  const lines = [
    '📊 *Lesi Iskole A/L Commerce – Bot Report*',
    `🕐 ${fmtDay(from)}  ${fmtTime(from)} – ${fmtTime(to)}`,
    '',
    `💬 New chats: *${h.newChats}*`,
    `📩 Messages in: ${h.msgsIn}  |  🤖 Bot replies: ${h.botReplies}${h.staffReplies ? `  |  👤 Staff: ${h.staffReplies}` : ''}`,
    `✅ New leads: *${h.leadCount}*`,
    `🔁 Duplicate numbers: ${h.duplicates}`,
    `❓ Unanswered: ${h.unanswered}${h.ignored ? `  |  🚫 Unrelated: ${h.ignored}` : ''}`,
    h.toTrainers || h.byTrainer || h.byAi ? `🧑‍🏫 To trainers: ${h.toTrainers}  |  answered by trainers: ${h.byTrainer}  |  by AI: ${h.byAi}` : '',
  ];
  if (includeLeadList && h.leads.length) {
    lines.push('', '*This hour\'s leads:*');
    h.leads.slice(0, 30).forEach((l, i) => lines.push(`${i + 1}. ${l.name || '-'} – ${displayPhone(l.phone)}`));
    if (h.leads.length > 30) lines.push(`… +${h.leads.length - 30} more (admin panel)`);
  }
  lines.push('', `━━ *Today (${fmtDay(from)})* ━━`,
    `💬 Chats: ${d.newChats}  |  ✅ Leads: *${d.leadCount}*  |  🔁 Duplicates: ${d.duplicates}`,
    `❓ Unanswered: ${d.unanswered}${waiting ? `  |  🙋 Need staff: ${waiting}` : ''}`);
  if (usage?.calls) lines.push(`🧠 AI calls: ${usage.calls} (${(usage.promptTokens + usage.completionTokens).toLocaleString()} tokens)`);
  return { from, to, text: lines.filter((l, i, a) => l !== '' || (a[i - 1] !== '' && i > 0)).join('\n') };
}

