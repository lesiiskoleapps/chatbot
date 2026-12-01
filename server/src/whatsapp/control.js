// Admin panel side: talk to the WhatsApp worker through MongoDB (works on Vercel Functions + Daemon).
import WaState from '../models/WaState.js';
import WaCommand from '../models/WaCommand.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getStatus() {
  const s = await WaState.findOne({ key: 'main' }).lean();
  if (!s) return { status: 'stopped', workerOnline: false, qr: null, me: null, log: [], groups: [], wanted: false };
  const workerOnline = Boolean(s.heartbeatAt && Date.now() - new Date(s.heartbeatAt).getTime() < 60e3);
  return {
    status: workerOnline ? s.status : 'worker_offline',
    workerOnline, wanted: s.wanted, qr: workerOnline ? s.qr : null, me: s.me, lastError: s.lastError,
    log: s.log || [], groups: s.groups || [], heartbeatAt: s.heartbeatAt, authSaved: Boolean(s.me),
    waVersion: s.waVersion || '', workingVersion: s.workingVersion || '',
    pairCode: workerOnline ? s.pairCode : null, pairPhone: s.pairPhone,
  };
}

/** Queue a job for the worker and wait for its result. */
export async function command(type, payload = {}, waitMs = 20000) {
  const st = await getStatus();
  if (!st.workerOnline) throw new Error('WhatsApp worker is not running (on Vercel: check the "whatsapp" daemon in the Daemons tab)');
  const cmd = await WaCommand.create({ type, payload });
  const until = Date.now() + waitMs;
  while (Date.now() < until) {
    await sleep(600);
    const c = await WaCommand.findById(cmd._id).lean();
    if (c.status === 'done') return c.result;
    if (c.status === 'error') throw new Error(c.error || 'WhatsApp job failed');
  }
  throw new Error('WhatsApp worker did not answer in time – try again');
}

export const startWhatsApp = async () => { await command('start', {}, 15000); return getStatus(); };
export const stopWhatsApp = async () => { await command('stop', {}, 15000); return getStatus(); };
export const reconnectWhatsApp = async () => { await command('reconnect', {}, 20000); return getStatus(); };
export async function setWaVersion(version) {
  const v = String(version || '').trim();
  if (v && !/^\d+\.\d+\.\d+$/.test(v)) throw new Error('Version looks like 2.3000.1027934701 (or empty = automatic)');
  await WaState.updateOne({ key: 'main' }, { $set: { waVersion: v } }, { upsert: true });
  return reconnectWhatsApp();
}
export const pairWhatsApp = async (phone) => { const r = await command('pair', { phone }, 45000); return { ...(await getStatus()), ...r }; };
export const logoutWhatsApp = async () => { await command('logout', {}, 20000); return getStatus(); };
export const sendText = (to, text) => command('send', { to, text }, 30000);
export const listGroups = () => command('groups', {}, 30000);
export const sendReportNow = (current) => command('report', { current }, 90000);
