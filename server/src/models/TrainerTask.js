import mongoose from 'mongoose';

// One unscripted customer question sent to trainer(s).
// new → sending → waiting → answered (trainer) | processing → ai (AI answered after the wait) | expired (no answer)
// "sending" / "processing" are short locks so a question is never sent or AI-answered twice.
const TrainerTaskSchema = new mongoose.Schema({
  code: { type: String, index: true },                            // short id shown to the trainer, e.g. K7P2
  contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
  question: { type: String, required: true },
  inMsg: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
  trainers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Trainer' }],
  sent: [{ trainer: { type: mongoose.Schema.Types.ObjectId, ref: 'Trainer' }, msgId: String, _id: false }],
  status: { type: String, enum: ['new', 'sending', 'waiting', 'processing', 'answered', 'ai', 'expired', 'cancelled'], default: 'new', index: true },
  updates: [{ text: String, sent: { type: Boolean, default: false }, at: { type: Date, default: Date.now }, _id: false }],   // more questions from the same customer
  aiNotified: { type: Boolean, default: false },                  // trainer told about the AI answer (only once)
  replyIds: { type: [String], default: [] },                      // trainer WhatsApp messages already used (no double answers)
  deadline: Date,
  answer: { type: String, default: '' },
  answeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Trainer', default: null },
  answeredAt: Date,
  answeredVia: { type: String, default: '' },                     // trainer | admin | ai
  delivered: { type: Boolean, default: false },                   // answer sent to the customer
  delivering: { type: Boolean, default: false },
  deliverTries: { type: Number, default: 0 },
  tokens: { type: Number, default: 0 },
  test: { type: Boolean, default: false },
  note: { type: String, default: '' },
}, { timestamps: true });

TrainerTaskSchema.index({ 'sent.msgId': 1 });
TrainerTaskSchema.index({ createdAt: -1 });
export default mongoose.model('TrainerTask', TrainerTaskSchema);
