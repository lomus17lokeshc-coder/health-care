import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, maxlength: 120 },
    message: { type: String, required: true, maxlength: 400 },
    type: {
      type: String,
      enum: ['token', 'queue', 'called', 'emergency', 'appointment', 'system'],
      default: 'queue',
    },
    relatedTokenId: { type: mongoose.Schema.Types.ObjectId, ref: 'QueueToken', default: null },
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export const Notification = mongoose.model('Notification', notificationSchema);
