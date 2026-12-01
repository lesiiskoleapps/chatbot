import mongoose from 'mongoose';

const DuplicateSchema = new mongoose.Schema({
  contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
  channel: String,
  from: String,          // WhatsApp number / web session that sent the same phone again
  name: String,
  test: Boolean,
  at: { type: Date, default: Date.now },
}, { _id: false });

const LeadSchema = new mongoose.Schema({
  name: { type: String, default: '' },
  phone: { type: String, required: true },                         // 94XXXXXXXXX  (one lead per phone = no duplicates)
  contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
  channel: String,
  from: String,                                                    // WhatsApp number that sent it
  test: { type: Boolean, default: false },
  shy: { type: Number, default: 0 },
  subjects: { type: [String], default: [] },
  status: { type: String, enum: ['new', 'called', 'registered', 'not_interested'], default: 'new' },
  note: { type: String, default: '' },
  duplicates: [DuplicateSchema],
}, { timestamps: true });

LeadSchema.index({ phone: 1, test: 1 }, { unique: true });          // test leads never block real ones
LeadSchema.index({ createdAt: -1 });
export default mongoose.model('Lead', LeadSchema);
