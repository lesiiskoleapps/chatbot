// WhatsApp connection scenarios with a fake WhatsApp socket (no phone / internet needed).
// Run: npm test   (uses node --experimental-test-module-mocks)
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel } from './memdb.js';

// ---- fake Baileys ----
const sockets = [];
function fakeSocket(opts = {}) {
  const handlers = {};
  const s = {
    version: opts.version ? opts.version.join('.') : 'built-in',
    authRef: opts.auth,
    authState: { creds: opts.auth?.creds || {} },
    async requestPairingCode(phone) { this.pairedFor = phone; return 'ABCD1234'; },
    ev: { on: (e, fn) => { (handlers[e] ||= []).push(fn); } },
    user: { id: '94700000000:1@s.whatsapp.net' },
    ended: false, loggedOut: false,
    end() { this.ended = true; },
    async logout() { this.loggedOut = true; },
    async sendMessage() { return { key: { id: 'm' + Math.random() } }; },
    async sendPresenceUpdate() {},
    async readMessages() {},
    async groupFetchAllParticipating() { return {}; },
    emit: async (e, data) => { for (const fn of handlers[e] || []) await fn(data); },
  };
  sockets.push(s);
  return s;
}
const DisconnectReason = { loggedOut: 401, connectionReplaced: 440, restartRequired: 515, connectionClosed: 428, timedOut: 408, badSession: 500 };
mock.module('@whiskeysockets/baileys', {
  defaultExport: fakeSocket,
  namedExports: { DisconnectReason, fetchLatestBaileysVersion: async () => ({ version: [2, 3000, 222], isLatest: true }),
    fetchLatestWaWebVersion: async () => ({ version: [2, 3000, 111], isLatest: true }), Browsers: { windows: () => ['Windows', 'Desktop', '10'] } },
});

// ---- fake login storage ----
const auth = { linked: true, cleared: 0 };
mock.module('../src/whatsapp/mongoAuth.js', {
  namedExports: {
    hasSavedLogin: async () => auth.linked,
    clearLogin: async () => { auth.linked = false; auth.cleared++; },
    flushAuth: async () => {},
    useMongoAuthState: async () => { auth.loads = (auth.loads || 0) + 1; return { state: { creds: {}, keys: {} }, saveCreds: async () => {} }; },
  },
});

const models = {};
for (const name of ['WaState', 'WaCommand', 'Contact', 'Message', 'Setting', 'Trainer', 'TrainerTask', 'Knowledge', 'Lead', 'Usage']) {
  models[name] = (await import(`../src/models/${name}.js`)).default;
  mockModel(models[name]);
}
const WaState = models.WaState;

mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
const flush = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };
const wait = async (ms) => { for (let t = 0; t < ms; t += 500) { mock.timers.tick(500); await flush(); } };
const last = () => sockets.at(-1);
const open = async () => { await last().emit('connection.update', { connection: 'open' }); await flush(); };
const drop = async (code) => { await last().emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: code }, message: 'x' } } }); await flush(); };
const status = async () => (await WaState.findOne({ key: 'main' }).lean()).status;

await WaState.create({ key: 'main', wanted: true, owner: '', status: 'connected' });
const bridge = await import('../src/whatsapp/bridge.js');

test('linked number connects by itself when the worker starts', async () => {
  await bridge.runWorker();
  await flush();
  assert.equal(sockets.length, 1);
  await open();
  await wait(1000);
  assert.equal(await status(), 'connected');
});

test('network drops → reconnects automatically, login kept, short drop still shows Connected', async () => {
  const before = sockets.length;
  await drop(428);
  await wait(3000);                         // 2 s backoff
  assert.equal(sockets.length, before + 1, 'new connection made');
  await open();
  await wait(1000);
  assert.equal(await status(), 'connected');
  assert.equal(auth.cleared, 0, 'login never deleted');
});

test('20 drops in a row → keeps trying (never gives up, never unlinks)', async () => {
  const before = sockets.length;
  for (let i = 0; i < 20; i++) { await drop(i % 2 ? 408 : 500); await wait(61000); }
  assert.equal(sockets.length, before + 20);
  assert.equal(auth.cleared, 0);
  assert.equal(await status(), 'reconnecting');
  await open();
  await wait(1000);
  assert.equal(await status(), 'connected');
});

test('one false "logged out" → checked again, NOT unlinked', async () => {
  const before = sockets.length;
  await drop(401);
  await wait(11000);
  assert.equal(sockets.length, before + 1, 'tried again');
  assert.equal(auth.cleared, 0, 'login kept');
  await open();
  await wait(1000);
  assert.equal(await status(), 'connected');
});

test('really unlinked on the phone → unlinked, stays unlinked (no QR loop)', async () => {
  await drop(401);
  await wait(11000);
  await drop(401);                          // second "logged out" in a row = real unlink
  await wait(1000);
  const n = sockets.length;
  assert.equal(auth.cleared, 1);
  assert.equal(await status(), 'logged_out');
  await wait(120000);
  assert.equal(sockets.length, n, 'no new connections after unlink');
  const st = await WaState.findOne({ key: 'main' }).lean();
  assert.equal(st.wanted, false);
});

test('press Connect after unlink → new link works and stays', async () => {
  auth.linked = true;                       // user scanned the new QR
  await WaState.updateOne({ key: 'main' }, { $set: { wanted: true } });
  await models.WaCommand.create({ type: 'start', status: 'pending' });
  await wait(2000);
  await open();
  await wait(1000);
  assert.equal(await status(), 'connected');
});

test('a second copy of the bot does NOT steal the login while the first is alive', async () => {
  const before = sockets.length;
  const second = await import('../src/whatsapp/bridge.js?copy=2');
  await second.runWorker();
  await wait(30000);
  assert.equal(sockets.length, before, 'second copy did not connect');
  assert.equal(await status(), 'connected');
});

test('405 before the QR → tries other WhatsApp Web versions, then the QR appears', async () => {
  // fresh, not-linked number
  auth.linked = false;
  await WaState.updateOne({ key: 'main' }, { $set: { wanted: true, workingVersion: '' } });
  await models.WaCommand.create({ type: 'reconnect', status: 'pending' });
  await wait(2000);
  const first = sockets.length;
  const tried = [last().version];
  for (let i = 0; i < 4; i++) { await drop(405); await wait(31000); tried.push(last().version); }
  assert.ok(sockets.length > first, 'kept trying');
  assert.ok(new Set(tried).size >= 3, `different versions tried: ${tried.join(', ')}`);
  assert.equal(await status(), 'version_error');
  await last().emit('connection.update', { qr: 'QRDATA' });
  await flush();
  await wait(1000);
  assert.equal(await status(), 'qr', 'QR shown');
  await open();
  await wait(1000);
  const st = await WaState.findOne({ key: 'main' }).lean();
  assert.equal(st.status, 'connected');
  assert.equal(st.workingVersion, last().version === 'built-in' ? '' : last().version, 'working version remembered');
});

test('after scanning: 515 "restart required" → reconnects at once with the SAME new login → Connected', async () => {
  const n = sockets.length;
  const loads = auth.loads;
  const authObj = last().authRef;
  await drop(515);
  await wait(1000);
  assert.equal(sockets.length, n + 1, 'reconnected within 1 s');
  assert.equal(last().authRef, authObj, 'same login object (not reloaded from the database)');
  assert.equal(auth.loads, loads, 'login not reloaded');
  assert.notEqual(await status(), 'reconnecting');
  await open();
  await wait(1000);
  assert.equal(await status(), 'connected');
  const log = (await WaState.findOne({ key: 'main' }).lean()).log.join('\n');
  assert.match(log, /Linked! WhatsApp asked for one restart/);
});

test('link with phone number: Get code → 8-character code shown → enter on phone → Connected', async () => {
  // unlink first
  auth.linked = false;
  await models.WaCommand.create({ type: 'logout', status: 'pending' });
  await wait(2000);
  const cmd = await models.WaCommand.create({ type: 'pair', status: 'pending', payload: { phone: '0771234567' } });
  for (let i = 0; i < 6; i++) {
    await wait(1000);
    if (sockets.length && last().emit) await last().emit('connection.update', { qr: 'QR' });
    await flush();
    const c = await models.WaCommand.findById(cmd._id).lean();
    if (c.status !== 'pending' && c.status !== 'running') break;
  }
  await wait(1000);
  const done = await models.WaCommand.findById(cmd._id).lean();
  assert.equal(done.status, 'done', done.error);
  assert.equal(done.result.code, 'ABCD-1234');
  assert.equal(last().pairedFor, '94771234567');
  const st = await WaState.findOne({ key: 'main' }).lean();
  assert.equal(st.status, 'pairing');
  assert.equal(st.pairCode, 'ABCD-1234');
  // user types the code on the phone → 515 → open
  auth.linked = true;
  await drop(515);
  await wait(1000);
  await open();
  await wait(1000);
  const after = await WaState.findOne({ key: 'main' }).lean();
  assert.equal(after.status, 'connected');
  assert.equal(after.pairCode, null);
});
