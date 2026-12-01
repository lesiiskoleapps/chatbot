// WhatsApp bridge (Baileys = WhatsApp Web, linked by scanning a QR code in the admin panel).
// Runs in the WhatsApp WORKER (a Vercel Daemon on Vercel, or inside `npm start` locally / on a VPS).
// The admin panel never talks to it directly: it writes jobs to MongoDB (WaCommand) and reads WaState.
// UNOFFICIAL: WhatsApp may block numbers that spam. The bot only answers people who write first.
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import pino from 'pino';
import makeWASocket, { DisconnectReason, fetchLatestBaileysVersion, fetchLatestWaWebVersion, Browsers } from '@whiskeysockets/baileys';
import { config } from '../config.js';
import Contact from '../models/Contact.js';
import Message from '../models/Message.js';
import WaState from '../models/WaState.js';
import WaCommand from '../models/WaCommand.js';
import { handleIncoming } from '../engine/bot.js';
import { getSettings } from '../engine/settings.js';
import { useMongoAuthState, hasSavedLogin, clearLogin, flushAuth } from './mongoAuth.js';
import { trainerByPhone, handleTrainerMessage, trainerCycle } from '../engine/trainers.js';

const logger = pino({ level: 'silent' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const INSTANCE = crypto.randomBytes(6).toString('hex');

const state = { status: 'stopped', qr: null, me: null, lastError: '', pairCode: null, pairPhone: null };
let pairUntil = 0;           // phone-number linking is active until this time
let sock = null;
let wanted = false;
let owner = false;
let reconnectTimer = null;
let shuttingDown = false;
const sentByBot = new Set();
const buffers = new Map();
const logLines = [];

// ---------------- shared state in MongoDB ----------------
let saveTimer = null;
function saveState(extra = {}) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    WaState.updateOne({ key: 'main', owner: INSTANCE }, {
      $set: { status: state.status, qr: state.qr, me: state.me, lastError: state.lastError, pairCode: state.pairCode, pairPhone: state.pairPhone, log: logLines.slice(0, 40), heartbeatAt: new Date(), ...extra },
    }).catch(() => {});
  }, 300);
}

function log(line) {
  const l = `${new Date().toLocaleString('en-GB', { timeZone: config.tz })}  ${line}`;
  console.log('[WA]', line);
  logLines.unshift(l);
  logLines.length = Math.min(logLines.length, 100);
  saveState();
}

const setStatus = (s) => { state.status = s; saveState(); };
export function isConnected() { return state.status === 'connected' && Boolean(sock); }
export function isOwner() { return owner; }

// ---------------- reading messages ----------------
const isPhoneJid = (j) => typeof j === 'string' && j.endsWith('@s.whatsapp.net');
function numberOf(key) {
  const jid = isPhoneJid(key.remoteJid) ? key.remoteJid : (isPhoneJid(key.remoteJidAlt) ? key.remoteJidAlt : (isPhoneJid(key.senderPn) ? key.senderPn : key.remoteJid));
  return (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}
function unwrap(c = {}) {
  return c.ephemeralMessage?.message || c.viewOnceMessage?.message || c.viewOnceMessageV2?.message
    || c.documentWithCaptionMessage?.message || c.editedMessage?.message || c;
}
function readMessage(m) {
  const c = unwrap(m.message || {});
  const text = c.conversation || c.extendedTextMessage?.text || c.buttonsResponseMessage?.selectedDisplayText
    || c.listResponseMessage?.title || c.templateButtonReplyMessage?.selectedDisplayText || c.interactiveResponseMessage?.body?.text;
  if (text) return { kind: 'text', text, quoted: c.extendedTextMessage?.contextInfo?.stanzaId || '' };
  if (c.imageMessage) return { kind: 'image', text: c.imageMessage.caption || '' };
  if (c.audioMessage) return { kind: 'audio', text: '' };
  if (c.videoMessage || c.ptvMessage) return { kind: 'video', text: c.videoMessage?.caption || '' };
  if (c.documentMessage) return { kind: 'document', text: c.documentMessage.fileName || '' };
  if (c.stickerMessage) return { kind: 'sticker', text: '' };
  return null;
}

async function contactFor(jid, number, pushName) {
  const key = `wa:${number || jid}`;
  const contact = await Contact.findOneAndUpdate(
    { key },
    { $setOnInsert: { key, channel: 'whatsapp', phone: /^94\d{9}$/.test(number) ? number : '', jid, pushName } },
    { upsert: true, new: true },
  );
  if (jid && contact.jid !== jid) contact.jid = jid;
  if (pushName && !contact.pushName) contact.pushName = pushName;
  return contact;
}

/** Send a text (bot reply, staff reply or report). `to` = jid or number. */
const sendingNow = new Map();     // text → time, for messages the bot sent in the last 2 minutes (chat ids can differ: phone vs LID)
const isOwnSend = (jid, text) => sendingNow.has(String(text).trim());
const seenTrainerMsgs = new Set(); // trainer WhatsApp message ids already handled

export async function sendText(to, text) {
  if (!isConnected()) throw new Error('WhatsApp is not connected');
  const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`;
  if (!jid.endsWith('@g.us')) {
    await sock.sendPresenceUpdate('composing', jid).catch(() => {});
    await sleep(Math.min(800 + text.length * 15, 4000));
  }
  // remember the text BEFORE sending: WhatsApp reports our own message back immediately,
  // sometimes before sendMessage() returns – it must never look like a staff/trainer message
  const mark = String(text).trim();
  sendingNow.set(mark, Date.now());
  let sent;
  try { sent = await sock.sendMessage(jid, { text }); }
  finally { setTimeout(() => sendingNow.delete(mark), 120000); }
  if (sent?.key?.id) { sentByBot.add(sent.key.id); if (sentByBot.size > 2000) sentByBot.delete(sentByBot.values().next().value); }
  if (!jid.endsWith('@g.us')) await sock.sendPresenceUpdate('paused', jid).catch(() => {});
  return { id: sent?.key?.id || '' };
}

async function processBuffered(jid) {
  const b = buffers.get(jid);
  buffers.delete(jid);
  if (!b) return;
  try {
    const contact = await contactFor(jid, b.number, b.pushName);
    for (const item of b.items.filter((x) => x.kind !== 'text')) {
      const r = await handleIncoming({ contact, text: item.text, kind: item.kind, waId: item.id });
      if (r.reply) await sendText(jid, r.reply);
    }
    const text = b.items.filter((x) => x.kind === 'text').map((x) => x.text).join('\n');
    if (!text) return;
    if (b.key) sock?.readMessages([b.key]).catch(() => {});
    const r = await handleIncoming({ contact, text, kind: 'text', waId: b.items.at(-1)?.id || '' });
    if (r.reply) {
      await sendText(jid, r.reply);
      log(`📤 ${b.pushName || b.number}: ${r.reply.slice(0, 60).replace(/\n/g, ' ')}`);
    }
  } catch (e) {
    log(`⚠️ reply failed: ${e.message}`);
  }
}

async function onMessages({ messages, type }) {
  if (type !== 'notify' && type !== 'append') return;
  const s = await getSettings();
  for (const m of messages) {
    const jid = m.key?.remoteJid || '';
    if (!jid || jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) continue;   // only 1:1 chats
    const ageSec = Date.now() / 1000 - Number(m.messageTimestamp || 0);
    if (ageSec > 6 * 3600) continue;
    const number = numberOf(m.key);
    if (!number || number === state.me) continue;
    const msg = readMessage(m);
    if (!msg) continue;

    if (m.key.fromMe) {
      // Staff replied from the phone → save it and pause the bot in this chat
      if (sentByBot.has(m.key.id) || isOwnSend(jid, msg.text) || ageSec > 300 || msg.kind !== 'text') continue;
      if (await trainerByPhone(number)) continue;   // bot → trainer chat, never a "staff reply"
      if (await Message.exists({ waId: m.key.id })) continue;
      const contact = await contactFor(jid, number, '');
      await Message.create({ contact: contact._id, channel: 'whatsapp', dir: 'out', by: 'admin', text: msg.text, source: 'manual', waId: m.key.id });
      const mins = Number(s.bot.autoResumeMinutes) || 0;
      Object.assign(contact, { paused: true, pausedUntil: mins ? new Date(Date.now() + mins * 60e3) : null, lastOutAt: new Date(), lastText: msg.text });
      await contact.save();
      continue;
    }
    // Trainer answering a question (reply to the question message, or "#CODE answer")
    const trainer = await trainerByPhone(number);
    if (trainer) {
      if (msg.kind !== 'text' || (!trainer.active && !msg.quoted)) continue;
      if (seenTrainerMsgs.has(m.key.id) || ageSec > 3600) continue;   // same message re-delivered after a reconnect
      seenTrainerMsgs.add(m.key.id);
      if (seenTrainerMsgs.size > 2000) seenTrainerMsgs.delete(seenTrainerMsgs.values().next().value);
      try {
        const answer = await handleTrainerMessage({ trainer, text: msg.text, quotedId: msg.quoted, msgId: m.key.id });
        if (answer) await sendText(jid, answer);
        log(`🧑‍🏫 ${trainer.name}: ${msg.text.slice(0, 50)}`);
        runTrainerCycle();   // deliver the answer to the customer now
      } catch (e) { log(`⚠️ trainer reply: ${e.message}`); }
      continue;
    }
    if (await Message.exists({ waId: m.key.id, dir: 'in' })) continue;   // already answered (e.g. by the previous worker during a redeploy)
    log(`📩 ${m.pushName || number}: ${msg.kind === 'text' ? msg.text.slice(0, 60) : '[' + msg.kind + ']'}`);
    const b = buffers.get(jid) || { items: [], number, pushName: m.pushName || '' };
    b.items.push({ ...msg, id: m.key.id });
    b.key = m.key;
    clearTimeout(b.timer);
    b.timer = setTimeout(() => processBuffered(jid), Math.max(0, Number(s.bot.debounceSeconds) || 0) * 1000);
    buffers.set(jid, b);
  }
}

// ---------------- connection ----------------
// ---------------- connection: stays linked until YOU unlink ----------------
// • Every disconnect (network, WhatsApp server restart, timeout…) → reconnect automatically, forever,
//   waiting 2 s, 4 s, 8 s … up to 60 s. The login is NEVER deleted for these.
// • The login is deleted ONLY when the device is really unlinked: on the phone (Linked devices → Log out)
//   or with "Unlink" in the admin panel. A single "logged out" signal is checked again first.
// • Short drops (back within 20 s) are not shown as "Reconnecting" in the admin panel.
let waVersion = null;          // WhatsApp Web version in use: { v: [2, 3000, n], from }
let authCache = null;          // WhatsApp login kept in memory between reconnects (e.g. the 515 restart right after linking)
let versionTry = 0;            // which version source to use (moves on after each 405)
let failures405 = 0;
let retries = 0;
let loggedOutHits = 0;
let showReconnectTimer = null;
const CODE_NAMES = { 401: 'logged out', 403: 'forbidden', 408: 'timed out', 411: 'multi-device mismatch', 428: 'connection closed', 440: 'replaced', 500: 'bad session', 503: 'WhatsApp unavailable', 515: 'restart required' };

// ---------------- WhatsApp Web version ----------------
// 405 "Connection Failure" before the QR = WhatsApp rejects the version the bot says it is.
// WhatsApp changes its version often, so we ask web.whatsapp.com for the current one, and after
// every 405 try the next source. The version that works is remembered for next time.
const parseVersion = (x) => {
  const n = String(x || '').match(/(\d+)\D+(\d+)\D+(\d+)/);
  return n ? [+n[1], +n[2], +n[3]] : null;
};
async function pickVersion() {
  const st = await WaState.findOne({ key: 'main' }).lean().catch(() => null);
  const sources = [
    ['admin setting', async () => parseVersion(st?.waVersion)],
    ['.env WA_VERSION', async () => parseVersion(process.env.WA_VERSION)],
    ['last working', async () => parseVersion(st?.workingVersion)],
    ['web.whatsapp.com', async () => { const r = await fetchLatestWaWebVersion({}); return r.isLatest ? r.version : null; }],
    ['Baileys GitHub', async () => { const r = await fetchLatestBaileysVersion(); return r.isLatest ? r.version : null; }],
    ['built-in', async () => null],
  ];
  for (let i = 0; i < sources.length; i++) {
    const [from, get] = sources[(versionTry + i) % sources.length];
    let v = null;
    try { v = await get(); } catch { /* next source */ }
    if (v || from === 'built-in') {
      versionTry = (versionTry + i) % sources.length;
      return { v, from };
    }
  }
  return { v: null, from: 'built-in' };
}

async function connect() {
  if (sock || !owner || shuttingDown || !wanted) return;
  clearTimeout(reconnectTimer);
  if (!['connected', 'reconnecting', 'version_error', 'replaced', 'blocked'].includes(state.status)) setStatus('starting');
  if (!authCache) { await flushAuth(); authCache = await useMongoAuthState(); }
  const { state: auth, saveCreds } = authCache;
  if (!waVersion) {
    waVersion = await pickVersion();
    log(`WhatsApp Web version ${waVersion.v ? waVersion.v.join('.') : '(built-in)'} – from ${waVersion.from}`);
  }
  const s = makeWASocket({
    auth, logger, browser: Browsers.windows('Desktop'),
    ...(waVersion.v ? { version: waVersion.v } : {}),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,   // no big history download after each reconnect
    keepAliveIntervalMs: 25000,
    connectTimeoutMs: 60000,
    defaultQueryTimeoutMs: 60000,
    retryRequestDelayMs: 500,
    getMessage: async () => undefined,
  });
  sock = s;
  s.ev.on('creds.update', saveCreds);
  s.ev.on('messages.upsert', (u) => onMessages(u).catch((e) => log(`⚠️ ${e.message}`)));
  s.ev.on('connection.update', async (u) => {
    if (sock !== s) return;
    if (u.qr) {
      state.qr = await QRCode.toDataURL(u.qr, { width: 320, margin: 2 });
      if (state.pairPhone && Date.now() < pairUntil) {
        // phone-number linking: one code per connection (a new connection needs a new code)
        if (!s.pairRequested) {
          s.pairRequested = true;
          await requestCode(s);
        }
      } else {
        if (state.pairPhone) { state.pairPhone = null; state.pairCode = null; log('Phone-number code expired – use the QR or ask for a new code'); }
        setStatus('qr');
        log('📷 Scan the QR code: WhatsApp → Linked devices → Link a device');
      }
    }
    if (u.connection === 'open') {
      clearTimeout(showReconnectTimer);
      retries = 0;
      loggedOutHits = 0;
      failures405 = 0;
      if (waVersion?.v) WaState.updateOne({ key: 'main' }, { $set: { workingVersion: waVersion.v.join('.') } }).catch(() => {});
      state.qr = null;
      state.pairCode = null;
      state.pairPhone = null;
      pairUntil = 0;
      state.me = (s.user?.id || '').split(':')[0].split('@')[0];
      state.lastError = '';
      setStatus('connected');
      await WaState.updateOne({ key: 'main' }, { $set: { wanted: true, me: state.me } }).catch(() => {});   // linked → stays linked
      log(`✅ Connected as ${state.me}`);
      refreshGroups().catch(() => {});
    }
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      const why = `${code ?? '?'} ${CODE_NAMES[code] || u.lastDisconnect?.error?.message || ''}`.trim();
      sock = null;
      if (!wanted || !owner || shuttingDown) { state.qr = null; setStatus('stopped'); return; }

      if (code === DisconnectReason.loggedOut && await hasSavedLogin()) {
        // Unlinked on the phone? Check once more before deleting anything (avoids false "logged out").
        loggedOutHits++;
        if (loggedOutHits < 2) {
          log('⚠️ WhatsApp said "logged out" – checking again in 10 s');
          reconnectTimer = setTimeout(() => connect().catch((e) => log(`⚠️ ${e.message}`)), 10000);
          return;
        }
        await forgetLogin();
        wanted = false;
        state.me = null;
        state.qr = null;
        await WaState.updateOne({ key: 'main' }, { $set: { wanted: false, me: null, groups: [] } }).catch(() => {});
        setStatus('logged_out');
        log('🔒 This device was unlinked from the phone. Press "Connect WhatsApp" to link again.');
        return;
      }
      if (code === DisconnectReason.loggedOut) {
        // not linked yet (QR expired / pairing cancelled) → new QR
        reconnectTimer = setTimeout(() => connect().catch((e) => log(`⚠️ ${e.message}`)), 3000);
        return;
      }

      if (code === DisconnectReason.restartRequired) {
        // NORMAL right after scanning the QR / entering the pairing code: WhatsApp asks for one reconnect.
        log('✅ Linked! WhatsApp asked for one restart (515 – normal) – connecting…');
        await flushAuth();            // the new login is fully saved first
        setStatus('starting');
        reconnectTimer = setTimeout(() => connect().catch((e) => { log(`⚠️ ${e.message}`); scheduleRetry(); }), 500);
        return;
      }
      let wait;
      if (code === DisconnectReason.connectionReplaced) wait = 30000;            // another copy connected
      else if (code === 403) wait = 10 * 60e3;                                         // number restricted by WhatsApp
      else wait = Math.min(2000 * 2 ** retries, 60000);
      if (code === 405) {
        // version rejected → next version source; a half-finished (never scanned) login is thrown away for a clean QR
        failures405++;
        versionTry++;
        waVersion = null;
        if (!await hasSavedLogin()) await forgetLogin();
        if (failures405 >= 3) {
          state.lastError = '405 – WhatsApp rejected the connection. Trying other WhatsApp Web versions. If it continues: WhatsApp page → "WhatsApp Web version".';
          setStatus('version_error');
          log(`⚠️ 405 – trying another WhatsApp Web version (try ${failures405})`);
          reconnectTimer = setTimeout(() => connect().catch((e) => { log(`⚠️ ${e.message}`); scheduleRetry(); }), Math.min(3000 * failures405, 30000));
          return;
        }
      }
      retries++;
      state.lastError = why;
      if (code === DisconnectReason.connectionReplaced) { setStatus('replaced'); log('⚠️ Another copy of the bot is using this WhatsApp login (stop the other one). Retrying in 30 s'); }
      else if (code === 403) { setStatus('blocked'); log('⛔ WhatsApp refused this number (403). Retrying in 10 min'); }
      else {
        log(`🔄 Connection dropped (${why}) – reconnecting in ${Math.round(wait / 1000)} s`);
        clearTimeout(showReconnectTimer);
        showReconnectTimer = setTimeout(() => { if (state.status !== 'connected' || !sock) setStatus('reconnecting'); }, 20000);
      }
      reconnectTimer = setTimeout(() => connect().catch((e) => { log(`⚠️ ${e.message}`); scheduleRetry(); }), wait);
    }
  });
}

// ---------------- link with phone number (8-digit code) instead of QR ----------------
async function requestCode(s) {
  try {
    const raw = await s.requestPairingCode(state.pairPhone);
    state.pairCode = String(raw).replace(/(.{4})(?=.)/, '$1-');
    setStatus('pairing');
    log(`🔢 Pairing code ${state.pairCode} for +${state.pairPhone}: WhatsApp → Linked devices → Link a device → "Link with phone number instead"`);
  } catch (e) {
    state.lastError = 'Pairing code: ' + e.message;
    log(`⚠️ Could not get a pairing code: ${e.message}`);
    setStatus('qr');
  }
}

/** Phone number → digits with country code (0771234567 → 94771234567). */
export function pairingNumber(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (/^0\d{9}$/.test(d)) d = '94' + d.slice(1);
  if (d.startsWith('00')) d = d.slice(2);
  return /^\d{10,15}$/.test(d) ? d : '';
}

async function forgetLogin() {
  authCache = null;
  await clearLogin();
}

function scheduleRetry() {
  clearTimeout(reconnectTimer);
  if (!wanted || !owner || shuttingDown) return;
  reconnectTimer = setTimeout(() => connect().catch((e) => { log(`⚠️ ${e.message}`); scheduleRetry(); }), Math.min(2000 * 2 ** retries++, 60000));
}

function disconnect() {
  clearTimeout(reconnectTimer);
  clearTimeout(showReconnectTimer);
  const s = sock;
  sock = null;
  try { s?.end?.(undefined); } catch { /* ignore */ }
  state.qr = null;
  setStatus('stopped');
}

async function refreshGroups() {
  if (!isConnected()) throw new Error('WhatsApp is not connected');
  const all = await sock.groupFetchAllParticipating();
  const groups = Object.values(all).map((g) => ({ id: g.id, name: g.subject, size: g.participants?.length || 0 })).sort((a, b) => a.name.localeCompare(b.name));
  await WaState.updateOne({ key: 'main' }, { $set: { groups } });
  return groups;
}

// ---------------- jobs from the admin panel ----------------
async function runCommand(cmd) {
  const p = cmd.payload || {};
  switch (cmd.type) {
    case 'start':
      wanted = true;
      retries = 0;
      loggedOutHits = 0;
      await WaState.updateOne({ key: 'main' }, { $set: { wanted: true } });
      await connect();
      return { ok: true };
    case 'reconnect':                 // e.g. after changing the WhatsApp Web version
      disconnect();
      wanted = true;
      retries = 0; failures405 = 0; loggedOutHits = 0;
      waVersion = null;
      await WaState.updateOne({ key: 'main' }, { $set: { wanted: true } });
      await connect();
      return { ok: true };
    case 'pair': {
      const phone = pairingNumber(p.phone);
      if (!phone) throw new Error('Enter the bot WhatsApp number, e.g. 0771234567 or 94771234567');
      if (await hasSavedLogin()) throw new Error('WhatsApp is already linked. Unlink first to link another number.');
      wanted = true;
      retries = 0; failures405 = 0; loggedOutHits = 0;
      state.pairPhone = phone;
      state.pairCode = null;
      state.lastError = '';
      pairUntil = Date.now() + 10 * 60e3;          // try for 10 minutes
      await WaState.updateOne({ key: 'main' }, { $set: { wanted: true } });
      if (sock && state.status === 'qr' && !sock.pairRequested) { sock.pairRequested = true; await requestCode(sock); }
      else { disconnect(); wanted = true; await forgetLogin(); await connect(); }   // clean login → code on the first QR event
      for (let i = 0; i < 60 && !state.pairCode && !state.lastError.startsWith('Pairing'); i++) await sleep(500);
      if (!state.pairCode) throw new Error(state.lastError || 'No code yet – wait a few seconds and look at the WhatsApp page');
      return { code: state.pairCode, phone };
    }
    case 'stop':
      wanted = false;
      await WaState.updateOne({ key: 'main' }, { $set: { wanted: false } });
      disconnect();
      return { ok: true };
    case 'logout':
      wanted = false;
      try { await sock?.logout(); } catch { /* ignore */ }   // removes the device from the phone's Linked devices
      disconnect();
      await forgetLogin();
      setStatus('logged_out');
      state.me = null;
      await WaState.updateOne({ key: 'main' }, { $set: { wanted: false, me: null, groups: [] } });
      log('Logged out and login removed');
      return { ok: true };
    case 'send':
      return sendText(String(p.to), String(p.text));
    case 'groups':
      return refreshGroups();
    case 'report': {
      const { sendReport } = await import('../reports/send.js');
      return sendReport({ manual: true, to: p.current ? new Date() : undefined });
    }
    default:
      throw new Error('Unknown job ' + cmd.type);
  }
}

async function pollCommands() {
  while (!shuttingDown) {
    try {
      if (owner) {
        const cmd = await WaCommand.findOneAndUpdate(
          { status: 'pending', createdAt: { $gte: new Date(Date.now() - 120e3) } },
          { $set: { status: 'running', owner: INSTANCE } },
          { sort: { createdAt: 1 }, new: true },
        );
        if (cmd) {
          try { cmd.result = await runCommand(cmd); cmd.status = 'done'; } catch (e) { cmd.status = 'error'; cmd.error = e.message; }
          await cmd.save();
          continue;
        }
      }
    } catch (e) { console.error('[WA] jobs:', e.message); }
    await sleep(1000);
  }
}

// ---------------- one worker holds the WhatsApp login ----------------
// Two copies connected with the same login kick each other off ("replaced" → reconnect loop).
// So only ONE worker may connect: it renews a lease every 10 s. Another copy (a 2nd server, `npm start`
// on a laptop, the next deploy) only takes over when the lease is older than 45 s, or when the old
// worker hands over on shutdown.
const LEASE_MS = 45000;

async function tryClaim() {
  const now = new Date();
  const doc = await WaState.findOneAndUpdate(
    { key: 'main', $or: [{ owner: { $in: ['', null, INSTANCE] } }, { heartbeatAt: null }, { heartbeatAt: { $lt: new Date(now - LEASE_MS) } }] },
    { $set: { owner: INSTANCE, heartbeatAt: now } },
    { new: true },
  ).catch(() => null);
  if (!doc) {
    // first start ever: create the state document
    if (!await WaState.exists({ key: 'main' })) {
      await WaState.create({ key: 'main', owner: INSTANCE, heartbeatAt: now }).catch(() => {});
      return tryClaim();
    }
    return false;
  }
  if (!owner) {
    owner = true;
    // wanted: pressed Connect before, or a finished link already saved → stay linked after every restart
    wanted = doc.wanted !== false && (doc.wanted === true || await hasSavedLogin());
    log(`Worker ${INSTANCE} is in charge of WhatsApp`);
    if (wanted && await hasSavedLogin()) await connect();
    else if (!wanted) setStatus(doc.status === 'logged_out' ? 'logged_out' : 'stopped');
    else await connect();   // wanted but not linked yet → show QR
  }
  return true;
}

async function heartbeat() {
  if (shuttingDown) return;
  if (owner) {
    const r = await WaState.updateOne({ key: 'main', owner: INSTANCE }, { $set: { heartbeatAt: new Date(), status: state.status } });
    if (r.matchedCount === 0) {
      owner = false;
      authCache = null;
      log('Another worker took over — standing by');
      disconnect();
    }
    return;
  }
  await tryClaim();
}

// ---------------- trainers: send questions, AI after wait, deliver answers ----------------
let cycleRunning = false;
async function runTrainerCycle() {
  if (!owner || cycleRunning || shuttingDown) return;
  cycleRunning = true;
  try { await trainerCycle({ send: sendText, connected: isConnected() }); }
  catch (e) { console.error('[WA] trainers:', e.message); }
  finally { cycleRunning = false; }
}

/** Start the WhatsApp worker loop (Vercel Daemon, or inside `npm start`). */
export async function runWorker() {
  if (!await tryClaim()) log('Another worker is connected to WhatsApp — standing by (this copy takes over if it stops)');
  setInterval(() => heartbeat().catch((e) => console.error('[WA] heartbeat:', e.message)), 10000);
  setInterval(runTrainerCycle, 5000);
  pollCommands();
}

/** SIGTERM: stop answering, close the socket (the login stays saved). */
export async function shutdownWorker() {
  shuttingDown = true;
  for (const [jid, b] of buffers) { clearTimeout(b.timer); await processBuffered(jid); }
  clearTimeout(reconnectTimer);
  clearTimeout(showReconnectTimer);
  await flushAuth().catch(() => {});      // all login keys saved before we go
  const s = sock;
  sock = null;
  try { s?.end?.(undefined); } catch { /* ignore */ }   // close only – never logout(): the device stays linked
  // hand over to the new worker (redeploy) straight away
  if (owner) await WaState.updateOne({ key: 'main', owner: INSTANCE }, { $set: { owner: '', heartbeatAt: new Date(0) } }).catch(() => {});
}
