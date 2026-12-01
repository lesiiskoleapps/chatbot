import mongoose from 'mongoose';

// One chat: a WhatsApp number, a public web-chat visitor, or an admin test session.
const ContactSchema = new mongoose.Schema({
  key: { type: String, unique: true, required: true },          // "wa:94771234567" | "web:<session>" | "test:<session>"
  channel: { type: String, enum: ['whatsapp', 'web', 'test'], required: true },
  test: { type: Boolean, default: false },
  phone: { type: String, default: '' },                           // WhatsApp number 94XXXXXXXXX (if known)
  jid: { type: String, default: '' },                             // WhatsApp chat id to reply to
  pushName: { type: String, default: '' },
  state: { type: String, enum: ['chat', 'awaiting_name', 'awaiting_phone', 'done'], default: 'chat' },
  pending: { name: { type: String, default: '' }, phone: { type: String, default: '' } },
  askedDetails: { type: Boolean, default: false },
  // guided script: shy → subjects → interest → pitched
  flow: {
    step: { type: String, enum: ['start', 'shy', 'subjects', 'interest', 'pitched', 'done'], default: 'start' },
    shy: { type: Number, default: 0 },                             // 1st / 2nd / 3rd shy (0 = not told)
    subjects: { type: [String], default: [] },                     // BS | Econ | Accounting
  },                 // last bot reply asked for name + phone
  lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
  paused: { type: Boolean, default: false },                       // admin took over
  pausedUntil: { type: Date, default: null },
  needsHuman: { type: Boolean, default: false },
  botReplies: { type: Number, default: 0 },
  lastCtaAt: { type: Number, default: -99 },
  unread: { type: Number, default: 0 },
  lastText: { type: String, default: '' },
  lastInAt: Date,
  lastOutAt: Date,
}, { timestamps: true });

ContactSchema.index({ updatedAt: -1 });
export default mongoose.model('Contact', ContactSchema);
