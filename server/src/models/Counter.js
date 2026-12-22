import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema(
  {
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    dateKey: { type: String, required: true }, // YYYY-MM-DD
    seq: { type: Number, default: 0 },
  },
  { timestamps: true }
);

counterSchema.index({ departmentId: 1, dateKey: 1 }, { unique: true });

export const Counter = mongoose.model('Counter', counterSchema);
