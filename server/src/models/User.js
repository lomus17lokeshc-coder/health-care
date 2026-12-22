import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['patient', 'doctor', 'nurse', 'admin'],
      default: 'patient',
      index: true,
    },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    specialty: { type: String, trim: true, default: '' },
    roomNumber: { type: String, trim: true, default: '' },
    availabilityStatus: {
      type: String,
      enum: ['Available', 'Busy', 'Break', 'Offline'],
      default: 'Available',
    },
    preferredLanguage: {
      type: String,
      enum: ['en', 'hi', 'te'],
      default: 'en',
    },
    isActive: { type: Boolean, default: true },
    isDemoAccount: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    phone: this.phone,
    role: this.role,
    departmentId: this.departmentId,
    specialty: this.specialty,
    roomNumber: this.roomNumber,
    availabilityStatus: this.availabilityStatus,
    preferredLanguage: this.preferredLanguage,
    isActive: this.isActive,
    isDemoAccount: this.isDemoAccount,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
