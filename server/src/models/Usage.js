import mongoose from 'mongoose';

// AI token usage per day (to keep the bill low and visible)
const UsageSchema = new mongoose.Schema({
  day: { type: String, unique: true },     // YYYY-MM-DD (Colombo)
  calls: { type: Number, default: 0 },
  promptTokens: { type: Number, default: 0 },
  completionTokens: { type: Number, default: 0 },
}, { timestamps: true });

export default mongoose.model('Usage', UsageSchema);
