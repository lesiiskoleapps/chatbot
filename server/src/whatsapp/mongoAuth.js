// WhatsApp login stored in MongoDB (Vercel Daemons have no permanent disk).
//
// Why this matters for "keeps reconnecting": WhatsApp's encryption keys change all the time.
// If two saves of the same key finish in the wrong order, the session breaks (decrypt errors →
// WhatsApp closes the connection again and again). So every save goes through ONE queue, in order,
// and reads come from memory first.
import mongoose from 'mongoose';
import { initAuthCreds, BufferJSON, proto } from '@whiskeysockets/baileys';

const col = () => mongoose.connection.collection('wa_auth');
const encode = (v) => JSON.stringify(v, BufferJSON.replacer);
const decode = (s) => JSON.parse(s, BufferJSON.reviver);

// one write at a time, in order
let queue = Promise.resolve();
const enqueue = (fn) => { queue = queue.then(fn, fn).catch((e) => console.error('[WA] auth save:', e.message)); return queue; };

export async function hasSavedLogin() {
  const d = await col().findOne({ _id: 'creds' });
  if (!d) return false;
  // only a FINISHED link counts: WhatsApp's signed device identity (set after QR scan or pairing code).
  // (A requested pairing code already stores the phone number in creds.me, so me.id is not enough.)
  try { const c = decode(d.value); return Boolean(c?.account || c?.registered); } catch { return false; }
}

export async function clearLogin() {
  await enqueue(() => col().deleteMany({}));
}

/** Wait until every pending save is in MongoDB (used before shutdown). */
export function flushAuth() { return queue; }

export async function useMongoAuthState() {
  const cache = new Map();   // id → value (null = known missing)
  const read = async (id) => {
    if (cache.has(id)) return cache.get(id);
    const d = await col().findOne({ _id: id });
    const v = d ? decode(d.value) : null;
    cache.set(id, v);
    return v;
  };
  const write = (id, v) => {
    cache.set(id, v);
    const value = encode(v);   // snapshot now – later changes to the object must not change what we save
    return enqueue(() => col().updateOne({ _id: id }, { $set: { value, at: new Date() } }, { upsert: true }));
  };
  const del = (id) => {
    cache.set(id, null);
    return enqueue(() => col().deleteOne({ _id: id }));
  };

  const creds = (await read('creds')) || initAuthCreds();
  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const out = {};
          await Promise.all(ids.map(async (id) => {
            let v = await read(`${type}-${id}`);
            if (type === 'app-state-sync-key' && v) v = proto.Message.AppStateSyncKeyData.fromObject(v);
            out[id] = v;
          }));
          return out;
        },
        set: async (data) => {
          const ops = [];
          for (const cat of Object.keys(data)) {
            for (const id of Object.keys(data[cat])) {
              const v = data[cat][id];
              ops.push(v ? write(`${cat}-${id}`, v) : del(`${cat}-${id}`));
            }
          }
          await Promise.all(ops);
        },
      },
    },
    saveCreds: () => write('creds', creds),
  };
}
