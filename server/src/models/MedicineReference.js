import mongoose from 'mongoose';

const medicineReferenceSchema = new mongoose.Schema(
  {
    genericName: { type: String, required: true, unique: true, trim: true },
    brandAliases: [{ type: String, trim: true }],
    activeIngredient: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    approvedUses: [{ type: String, trim: true }],
    precautions: [{ type: String, trim: true }],
    warnings: [{ type: String, trim: true }],
    commonSideEffects: [{ type: String, trim: true }],
    source: { type: String, required: true },
    sourceUrl: { type: String, default: '' },
    lastChecked: { type: String, default: '2026-12-01' },
    verificationStatus: {
      type: String,
      enum: ['Verified Public Reference'],
      default: 'Verified Public Reference',
    },
  },
  { timestamps: true }
);

medicineReferenceSchema.index({ genericName: 'text', activeIngredient: 'text', brandAliases: 'text' });

export const MedicineReference = mongoose.model('MedicineReference', medicineReferenceSchema);
