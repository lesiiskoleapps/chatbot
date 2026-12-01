import mongoose from 'mongoose';

const ReportSchema = new mongoose.Schema({
  from: Date,
  to: Date,
  text: String,
  sentTo: [String],
  ok: Boolean,
  error: String,
  manual: Boolean,
}, { timestamps: true });

ReportSchema.index({ createdAt: -1 });
export default mongoose.model('Report', ReportSchema);
