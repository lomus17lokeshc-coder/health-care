import mongoose from 'mongoose';

export const TOKEN_STATUSES = [
  'Waiting',
  'Checked In',
  'Called',
  'In Consultation',
  'Completed',
  'Skipped',
  'Cancelled',
];

export const ACTIVE_TOKEN_STATUSES = ['Waiting', 'Checked In', 'Called', 'In Consultation'];

const queueTokenSchema = new mongoose.Schema(
  {
    tokenNumber: { type: String, required: true, index: true },
    sequenceNumber: { type: Number, required: true },
    dateKey: { type: String, required: true, index: true }, // YYYY-MM-DD
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    // Stored separately for staff operational view; NEVER returned on public display endpoints.
    patientDisplayName: { type: String, required: true, trim: true, maxlength: 100 },
    patientAgeGroup: { type: String, enum: ['Child', 'Adult', 'Senior', 'Unspecified'], default: 'Unspecified' },
    patientContactPhone: { type: String, trim: true, maxlength: 20, default: '' },
    visitType: { type: String, enum: ['self', 'appointment', 'walk-in'], default: 'self' },
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    assignedDoctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: TOKEN_STATUSES, default: 'Waiting', index: true },
    priorityLevel: { type: String, enum: ['normal', 'emergency'], default: 'normal' },
    priorityRank: { type: Number, default: 0, index: true },
    priorityApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    priorityReason: { type: String, trim: true, maxlength: 240, default: '' },
    qrCodeText: { type: String, required: true },
    checkedInAt: { type: Date, default: null },
    calledAt: { type: Date, default: null },
    consultationStartedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    consultationDurationMinutes: { type: Number, default: null },
    staffNote: { type: String, trim: true, maxlength: 240, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Guarantees unique token numbers per department per day even under concurrent requests
queueTokenSchema.index({ departmentId: 1, dateKey: 1, sequenceNumber: 1 }, { unique: true });

// Prevents a registered patient from holding duplicate active tokens in the same department on the same day
queueTokenSchema.index(
  { patientId: 1, departmentId: 1, dateKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      patientId: { $type: 'objectId' },
      status: { $in: ACTIVE_TOKEN_STATUSES },
    },
  }
);

export const QueueToken = mongoose.model('QueueToken', queueTokenSchema);
