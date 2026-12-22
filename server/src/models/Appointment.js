import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    scheduledDate: { type: String, required: true }, // YYYY-MM-DD
    timeSlot: { type: String, required: true },
    reasonBrief: { type: String, trim: true, maxlength: 160, default: '' },
    status: {
      type: String,
      enum: ['Booked', 'Checked In', 'Completed', 'Cancelled'],
      default: 'Booked',
    },
    tokenId: { type: mongoose.Schema.Types.ObjectId, ref: 'QueueToken', default: null },
  },
  { timestamps: true }
);

export const Appointment = mongoose.model('Appointment', appointmentSchema);
