// Posting the hourly report (runs in the WhatsApp worker, which holds the WhatsApp connection).
import cron from 'node-cron';
import { config } from '../config.js';
import Report from '../models/Report.js';
import { getSettings } from '../engine/settings.js';
import { sendText, isConnected, isOwner } from '../whatsapp/bridge.js';
import { buildReport, startOfLocal, localParts } from './build.js';

/** Build and post the report to every chosen group/number. */
export async function sendReport({ manual = false, to } = {}) {
  const s = await getSettings();
  const r = await buildReport(to, { includeLeadList: s.report.includeLeadList });
  const targets = [...(s.report.groups || []), ...(s.report.numbers || []).map((n) => String(n).replace(/\D/g, ''))].filter(Boolean);
  const doc = { from: r.from, to: r.to, text: r.text, sentTo: [], ok: false, manual };
  if (!targets.length) doc.error = 'No group or number selected (admin → WhatsApp / Reports)';
  else if (!isConnected()) doc.error = 'WhatsApp is not connected';
  else {
    const errors = [];
    for (const t of targets) {
      try { await sendText(t, r.text); doc.sentTo.push(t); } catch (e) { errors.push(`${t}: ${e.message}`); }
    }
    doc.ok = doc.sentTo.length > 0;
    if (errors.length) doc.error = errors.join('; ');
  }
  await Report.create(doc);
  return doc;
}

let lastSentHour = null;
export function startScheduler() {
  cron.schedule('* * * * *', async () => {
    try {
      if (!isOwner()) return;   // only the worker that holds the WhatsApp login posts
      const s = await getSettings();
      if (!s.report.enabled) return;
      const now = new Date();
      const { hour, minute } = localParts(now);
      if (minute !== Number(s.report.minute || 0)) return;
      if (hour < Number(s.report.startHour) || hour > Number(s.report.endHour)) return;
      const key = startOfLocal(now, 'hour').toISOString();
      if (lastSentHour === key) return;
      lastSentHour = key;
      if (await Report.exists({ to: startOfLocal(now, 'hour'), manual: false })) return;   // already posted (e.g. during a redeploy)
      const doc = await sendReport({ to: startOfLocal(now, 'hour') });
      console.log(`📊 Hourly report: ${doc.ok ? 'sent to ' + doc.sentTo.length : 'not sent – ' + doc.error}`);
    } catch (e) {
      console.error('report error', e.message);
    }
  }, { timezone: config.tz });
  console.log('⏰ Hourly report scheduler on');
}
