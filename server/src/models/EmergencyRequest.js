import mongoose from 'mongoose';

const emergencyRequestSchema = new mongoose.Schema(
  {
    tokenId: { type: mongoose.Schema.Types.ObjectId, ref: 'QueueToken', default: null },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    patientNamePrivate: { type: String, required: true, trim: true, maxlength: 100 },
    category: {
      type: String,
      enum: ['urgent_pain', 'breathing_difficulty', 'high_fever_child', 'injury_bleeding', 'elderly_distress', 'other'],
      default: 'other',
    },
    description: { type: String, required: true, trim: true, maxlength: 400 },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewNote: { type: String, trim: true, maxlength: 300, default: '' },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const EmergencyRequest = mongoose.model('EmergencyRequest', emergencyRequestSchema);
