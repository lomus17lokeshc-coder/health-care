import mongoose from 'mongoose';

const departmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 8 },
    description: { type: String, trim: true, maxlength: 240, default: '' },
    floor: { type: String, trim: true, default: 'Ground Floor' },
    roomNumber: { type: String, trim: true, default: 'Room 101' },
    avgConsultationMinutes: { type: Number, default: 10, min: 3, max: 60 },
    openHours: { type: String, default: '08:30 AM - 04:00 PM' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Department = mongoose.model('Department', departmentSchema);
