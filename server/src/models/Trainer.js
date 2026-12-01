import mongoose from 'mongoose';

// Staff/teachers who answer questions the script doesn't cover (on their own WhatsApp).
const TrainerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  phone: { type: String, required: true, unique: true },          // 94XXXXXXXXX
  active: { type: Boolean, default: true },
  answered: { type: Number, default: 0 },
  lastAssignedAt: { type: Date, default: null },
}, { timestamps: true });

export default mongoose.model('Trainer', TrainerSchema);
