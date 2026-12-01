import mongoose from 'mongoose';

// The bot's trained memory: question variants -> one answer. Answered with 0 tokens.
const KnowledgeSchema = new mongoose.Schema({
  questions: { type: [String], default: [] },
  answer: { type: String, required: true },
  tag: { type: String, default: '' },                             // e.g. intro, price, times
  source: { type: String, enum: ['script', 'trained', 'ai'], default: 'trained' },
  status: { type: String, enum: ['active', 'pending', 'disabled'], default: 'active' },  // pending = AI answer waiting for review
  hits: { type: Number, default: 0 },
  lastUsedAt: Date,
}, { timestamps: true });

export default mongoose.model('Knowledge', KnowledgeSchema);
