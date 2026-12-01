import Knowledge from '../models/Knowledge.js';
import Setting from '../models/Setting.js';
import { matcher } from './matcher.js';
import { SCRIPT_KNOWLEDGE, SCRIPT_VERSION, SCRIPT_TEXT, DEFAULT_SETTINGS } from './defaults.js';
import { getSettings, replaceSettings } from './settings.js';

const byId = new Map();
let trainedAt = null;
let version = null;      // which training this process has loaded
let checkedAt = 0;

export async function seedKnowledgeIfEmpty() {
  if (await Knowledge.estimatedDocumentCount() === 0) {
    await Knowledge.insertMany(SCRIPT_KNOWLEDGE);
    console.log(`🌱 Loaded ${SCRIPT_KNOWLEDGE.length} answers from the A/L Commerce script`);
  }
  await migrateScript();
}

/**
 * New built-in script version → replace the old script answers, prices and fixed messages.
 * Answers you trained yourself (source "trained") are kept.
 */
export async function migrateScript() {
  const cur = await getSettings();
  if ((cur.scriptVersion || 0) >= SCRIPT_VERSION) return false;
  await Knowledge.deleteMany({ source: 'script' });
  await Knowledge.insertMany(SCRIPT_KNOWLEDGE);
  await replaceSettings({
    ...cur,
    scriptVersion: SCRIPT_VERSION,
    vars: { ...DEFAULT_SETTINGS.vars },
    messages: { ...DEFAULT_SETTINGS.messages },
    facts: DEFAULT_SETTINGS.facts,
    ai: { ...DEFAULT_SETTINGS.ai, enabled: cur.ai?.enabled ?? true, autoLearn: cur.ai?.autoLearn ?? true },
    bot: { ...cur.bot, ctaEvery: DEFAULT_SETTINGS.bot.ctaEvery, guidedFlow: true },
    script: { ...DEFAULT_SETTINGS.script, ...(cur.script || {}), text: cur.script?.text || SCRIPT_TEXT },
  });
  await retrain();
  console.log(`📜 Script updated to version ${SCRIPT_VERSION} (${SCRIPT_KNOWLEDGE.length} answers)`);
  return true;
}

/** Build the local model from the database (no version bump). */
export async function loadModel() {
  const [entries, v] = await Promise.all([
    Knowledge.find({ status: { $in: ['active', 'pending'] } }).lean(),
    Setting.findOne({ key: 'kbVersion' }).lean(),
  ]);
  byId.clear();
  for (const e of entries) byId.set(String(e._id), e);
  matcher.build(entries);
  trainedAt = new Date();
  version = v?.value ?? 0;
  checkedAt = Date.now();
  return { entries: entries.length, questions: matcher.size, trainedAt };
}

/** After any training change: rebuild here, and tell every other process (web functions + WhatsApp worker) to reload. */
export async function retrain() {
  await Setting.updateOne({ key: 'kbVersion' }, { $set: { value: Date.now() } }, { upsert: true });
  return loadModel();
}

/** Reload when another process trained the bot (checked at most every 5 s). */
export async function ensureModelFresh() {
  if (version !== null && Date.now() - checkedAt < 5000) return;
  checkedAt = Date.now();
  const v = await Setting.findOne({ key: 'kbVersion' }).lean();
  if (version === null || (v?.value ?? 0) !== version) await loadModel();
}

export function getEntry(id) { return byId.get(String(id)); }
export function modelInfo() { return { entries: byId.size, questions: matcher.size, trainedAt }; }

export async function markUsed(id) {
  await Knowledge.updateOne({ _id: id }, { $inc: { hits: 1 }, $set: { lastUsedAt: new Date() } }).catch(() => {});
}

/**
 * Teach the bot: "for this question, this is the right answer".
 * If an entry already has exactly this answer, the question is added to it; otherwise a new entry is created.
 */
export async function teach({ question, answer, entryId = null, tag = '' }) {
  question = String(question || '').trim();
  answer = String(answer || '').trim();
  if (!answer) throw new Error('Answer is required');
  let entry = entryId ? await Knowledge.findById(entryId) : await Knowledge.findOne({ answer, status: { $ne: 'disabled' } });
  if (entry && entry.answer === answer) {
    if (question && !entry.questions.includes(question)) entry.questions.push(question);
    if (entry.status === 'pending') { entry.status = 'active'; entry.source = 'trained'; }
    await entry.save();
  } else {
    entry = await Knowledge.create({ questions: question ? [question] : [], answer, tag, source: 'trained', status: 'active' });
  }
  await retrain();
  return entry;
}
