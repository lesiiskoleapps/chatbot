import mongoose from 'mongoose';

const MessageSchema = new mongoose.Schema({
  contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', index: true, required: true },
  channel: { type: String, enum: ['whatsapp', 'web', 'test'] },
  test: { type: Boolean, default: false },
  dir: { type: String, enum: ['in', 'out'], required: true },
  by: { type: String, enum: ['customer', 'bot', 'admin', 'trainer'], required: true },
  text: { type: String, default: '' },
  kind: { type: String, default: 'text' },                         // text | image | audio | document | ...
  // how the bot produced this reply (out) or what happened to the question (in)
  source: { type: String, enum: ['kb', 'ai', 'flow', 'manual', 'trainer', 'none', ''], default: '' },
  kb: { type: mongoose.Schema.Types.ObjectId, ref: 'Knowledge', default: null },
  score: { type: Number, default: 0 },
  tokens: { type: Number, default: 0 },
  ignored: { type: Boolean, default: false },                      // in: not related to the course -> no reply
  unanswered: { type: Boolean, default: false },                   // in: related but bot had no answer
  resolved: { type: Boolean, default: false },
  wrong: { type: Boolean, default: false },                        // out: admin marked it wrong
  corrected: { type: String, default: '' },
  waId: { type: String, default: '' },
}, { timestamps: true });

MessageSchema.index({ createdAt: -1 });
MessageSchema.index({ unanswered: 1, resolved: 1 });
export default mongoose.model('Message', MessageSchema);
