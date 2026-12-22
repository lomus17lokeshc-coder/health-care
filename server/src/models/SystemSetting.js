import mongoose from 'mongoose';

const systemSettingSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    hospitalName: { type: String, default: 'CareQueue Community Hospital & OPD' },
    hospitalTagline: { type: String, default: 'Simple, private, real-time queue care for every patient' },
    emergencyHelpline: { type: String, default: '108' },
    allowWalkInRegistration: { type: Boolean, default: true },
    defaultWaitBufferMinutes: { type: Number, default: 2, min: 0, max: 30 },
    retentionDaysOperationalLogs: { type: Number, default: 90, min: 7, max: 730 },
  },
  { timestamps: true }
);

export const SystemSetting = mongoose.model('SystemSetting', systemSettingSchema);
