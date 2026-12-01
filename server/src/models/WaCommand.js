import mongoose from 'mongoose';

// Admin panel → WhatsApp worker jobs (send a message, connect, list groups, post report…)
const WaCommandSchema = new mongoose.Schema({
  type: { type: String, required: true },          // start | stop | logout | send | groups | report
  payload: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: { type: String, default: 'pending' },    // pending | running | done | error
  result: { type: mongoose.Schema.Types.Mixed },
  error: String,
  owner: String,
}, { timestamps: true });

WaCommandSchema.index({ status: 1, createdAt: 1 });
WaCommandSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 86400 });
export default mongoose.model('WaCommand', WaCommandSchema);
