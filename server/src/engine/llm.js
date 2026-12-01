// AI fallback — only called when the trained answers can't answer. Kept small on purpose (low tokens).
import { config } from '../config.js';
import Usage from '../models/Usage.js';
import { fill } from './settings.js';

export function aiAvailable(settings) {
  return Boolean(config.openaiKey && settings?.ai?.enabled);
}

// Fallback list (the admin panel asks OpenAI for the live list of models your key can use).
export const KNOWN_MODELS = [
  'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-terra', 'gpt-6.1-sol', 'gpt-6-luna', 'gpt-6-sol', 'gpt-6-astra',
  'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.6-luna', 'gpt-5.5', 'gpt-5.4', 'gpt-5.4-mini', 'gpt-5.2',
];
export const LATEST_MODEL = 'gpt-6.2-sol';
export const currentModel = (settings) => settings?.ai?.model || config.openaiModel || LATEST_MODEL;

const isReasoningModel = (m) => /^(gpt-5|gpt-6|gpt-7|o\d)/i.test(m);

/** One Chat Completions call with automatic fixes for model differences. */
export async function chat({ model, messages, maxTokens = 500, effort = 'low', json = false, timeoutMs = 60000 }) {
  const body = { model, messages, max_completion_tokens: maxTokens };
  if (effort && isReasoningModel(model)) body.reasoning_effort = effort;
  if (json) body.response_format = { type: 'json_object' };
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${config.openaiBase}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.openaiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const pt = data.usage?.prompt_tokens || 0;
      const ct = data.usage?.completion_tokens || 0;
      await Usage.updateOne({ day: todayKey() }, { $inc: { calls: 1, promptTokens: pt, completionTokens: ct } }, { upsert: true }).catch(() => {});
      return { data, pt, ct, text: String(data.choices?.[0]?.message?.content || '').trim() };
    }
    const err = String(data?.error?.message || `AI error ${res.status}`);
    // model doesn't accept this reasoning effort / parameter → adjust and retry once
    if (res.status === 400 && /reasoning/i.test(err) && body.reasoning_effort) {
      body.reasoning_effort = body.reasoning_effort === 'none' || body.reasoning_effort === 'minimal' ? 'low' : undefined;
      if (!body.reasoning_effort) delete body.reasoning_effort;
      continue;
    }
    if (res.status === 400 && /max_completion_tokens/i.test(err) && body.max_completion_tokens) {
      body.max_tokens = body.max_completion_tokens; delete body.max_completion_tokens; continue;
    }
    if (res.status === 400 && /response_format/i.test(err) && body.response_format) { delete body.response_format; continue; }
    throw new Error(err);
  }
  throw new Error('AI request failed');
}

/** Models your API key can use (chat models only), newest first. */
export async function listModels() {
  if (!config.openaiKey) return { models: KNOWN_MODELS, live: false };
  try {
    const res = await fetch(`${config.openaiBase}/models`, { headers: { Authorization: `Bearer ${config.openaiKey}` }, signal: AbortSignal.timeout(15000) });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || res.status);
    const skip = /(embed|tts|whisper|dall-e|image|audio|realtime|transcribe|moderation|search|computer-use|cyber|codex|babbage|davinci|instruct|sora|daybreak)/i;
    const ids = (data.data || []).map((m) => m.id).filter((id) => /^(gpt-|o\d|chatgpt)/i.test(id) && !skip.test(id));
    const ver = (id) => { const m = id.match(/(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
    ids.sort((a, b) => ver(b) - ver(a) || a.length - b.length || a.localeCompare(b));
    return { models: ids.length ? ids : KNOWN_MODELS, live: ids.length > 0 };
  } catch (e) {
    return { models: KNOWN_MODELS, live: false, error: e.message };
  }
}

export function todayKey(d = new Date()) {
  return d.toLocaleDateString('en-CA', { timeZone: config.tz });   // YYYY-MM-DD
}

/**
 * Returns { text: string|null, tokens, related } — text null + related false = not about the course (do not reply).
 */
export async function askAI({ message, history = [], hints = [], settings }) {
  const facts = fill(settings.facts, settings);
  const system = [
    'You are the WhatsApp assistant of the "Lesi Iskole A/L Commerce" course in Sri Lanka.',
    'Answer ONLY from FACTS (and HINTS). Never invent prices, dates, names or promises. If FACTS do not contain the answer, say a staff member will contact them soon.',
    'Write like the customer: Sinhala script by default, Singlish if they write Singlish, English if they write English. Short and friendly: max 3 short sentences, WhatsApp style, 1-2 emojis. Use correct Sinhala spelling.',
    'Do not ask for name or phone number (the system does that).',
    'If the message is not related to this course, studies, A/L, classes, fees or registering (spam, other products, personal chat, jokes), reply exactly: NO_REPLY',
    `FACTS:\n${facts}`,
    hints.length ? `HINTS (approved answers to similar questions):\n${hints.map((h, i) => `${i + 1}. Q: ${h.q}\nA: ${h.a.slice(0, 350)}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');

  const messages = [{ role: 'system', content: system }];
  for (const h of history.slice(-(settings.ai.historyMessages || 4))) {
    messages.push({ role: h.dir === 'in' ? 'user' : 'assistant', content: String(h.text || '').slice(0, 400) });
  }
  messages.push({ role: 'user', content: String(message).slice(0, 800) });

  const { data, pt, ct } = await chat({ model: currentModel(settings), messages, maxTokens: settings.ai.maxTokens || 500, effort: settings.ai.reasoningEffort });
  const text = String(data.choices?.[0]?.message?.content || '').trim();
  if (!text && data.choices?.[0]?.finish_reason === 'length') throw new Error('AI used all its tokens before answering – raise "Max reply tokens" or lower reasoning effort');
  if (!text || /^NO_REPLY\b/i.test(text) || text.includes('NO_REPLY')) return { text: null, tokens: pt + ct, related: false };
  return { text, tokens: pt + ct, related: true };
}
