import mongoose from 'mongoose';

// WhatsApp worker state, written by the worker (Vercel Daemon), read by the admin panel.
const WaStateSchema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'main' },
  status: { type: String, default: 'stopped' },   // stopped | starting | qr | pairing | connected | reconnecting | logged_out | replaced
  wanted: { type: Boolean, default: false },       // admin pressed Connect (worker reconnects after restarts)
  qr: { type: String, default: null },
  me: { type: String, default: null },
  lastError: { type: String, default: '' },
  log: { type: [String], default: [] },
  groups: { type: Array, default: [] },
  owner: { type: String, default: '' },            // worker instance holding the WhatsApp login
  heartbeatAt: Date,
  pairCode: { type: String, default: null },        // 8-character code for "Link with phone number instead"
  pairPhone: { type: String, default: null },
  waVersion: { type: String, default: '' },        // admin override, e.g. 2.3000.1027934701 ('' = automatic)
  workingVersion: { type: String, default: '' },   // last version that connected
}, { timestamps: true });

export default mongoose.model('WaState', WaStateSchema);
