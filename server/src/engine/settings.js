import Setting from '../models/Setting.js';
import { DEFAULT_SETTINGS } from './defaults.js';

let cache = null;
let loadedAt = 0;
const TTL = 15000;   // re-read every 15 s: the admin panel (Function) and WhatsApp worker (Daemon) are separate processes

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
export function deepMerge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : v;
  return out;
}

export async function getSettings() {
  if (cache && Date.now() - loadedAt < TTL) return cache;
  const doc = await Setting.findOne({ key: 'main' }).lean();
  cache = deepMerge(DEFAULT_SETTINGS, doc?.value || {});
  loadedAt = Date.now();
  return cache;
}

export async function updateSettings(patch) {
  const current = await getSettings();
  const next = deepMerge(current, patch || {});
  await Setting.updateOne({ key: 'main' }, { $set: { value: next } }, { upsert: true });
  cache = next;
  loadedAt = Date.now();
  return next;
}

/** "{{m3}}" -> settings.vars.m3, "{{askShy}}" -> settings.messages.askShy (and any extra values passed in) */
export function fill(text, settings, extra = {}, depth = 0) {
  const vars = { ...(settings?.vars || {}), ...extra };
  return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => {
    if (vars[k] !== undefined) return String(vars[k]);
    const msg = settings?.messages?.[k];
    if (msg !== undefined && depth < 2) return fill(msg, settings, extra, depth + 1);
    return m;
  });
}

/** Replace the whole stored settings object (used by the script migration). */
export async function replaceSettings(next) {
  await Setting.updateOne({ key: 'main' }, { $set: { value: next } }, { upsert: true });
  cache = next;
  loadedAt = Date.now();
  return next;
}
