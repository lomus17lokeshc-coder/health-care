import http from 'http';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import { logger } from '../config/logger.js';
import { initSocket } from '../services/socketService.js';
import { createApp } from '../app.js';
import { Department } from '../models/Department.js';
import { User } from '../models/User.js';
import { QueueToken } from '../models/QueueToken.js';
import { Counter } from '../models/Counter.js';
import { MedicineReference } from '../models/MedicineReference.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { getTodayDateKey } from '../services/tokenService.js';

/**
 * Zero-setup demo launcher using mongodb-memory-server when local MongoDB is not running.
 * NOTE: Data resets when this process stops. For persistent storage, run `npm start` with MongoDB.
 */
async function seedDemo() {
  await SystemSetting.findOneAndUpdate(
    { key: 'default' },
    {
      $setOnInsert: {
        key: 'default',
        hospitalName: 'CareQueue Community Hospital & OPD (Demo)',
        emergencyHelpline: '108',
        allowWalkInRegistration: true,
        defaultWaitBufferMinutes: 2,
      },
    },
    { upsert: true }
  );

  const deptDefs = [
    { name: 'General Medicine (OPD)', code: 'GEN', description: 'Fever, cough, BP, sugar, and general checkups.', floor: 'Ground Floor', roomNumber: 'Room 101', avgConsultationMinutes: 8, openHours: '08:30 AM - 04:00 PM' },
    { name: 'Pediatrics (Child Care)', code: 'PED', description: 'Child care and routine immunizations.', floor: 'First Floor', roomNumber: 'Room 202', avgConsultationMinutes: 10, openHours: '09:00 AM - 03:30 PM' },
    { name: 'Orthopedics (Bone & Joint)', code: 'ORT', description: 'Joint pain, fractures, and sprains.', floor: 'First Floor', roomNumber: 'Room 206', avgConsultationMinutes: 12, openHours: '09:00 AM - 02:30 PM' },
    { name: 'Cardiology (Heart Care)', code: 'CAR', description: 'Heart checkups, ECG review, hypertension.', floor: 'Second Floor', roomNumber: 'Room 304', avgConsultationMinutes: 15, openHours: '09:30 AM - 02:00 PM' },
  ];

  const deptMap = {};
  for (const d of deptDefs) {
    deptMap[d.code] = await Department.findOneAndUpdate({ code: d.code }, { $setOnInsert: d }, { upsert: true, new: true });
  }

  const meds = [
    { genericName: 'Paracetamol (Acetaminophen)', brandAliases: ['dolo', 'dolo 650', 'crocin', 'calpol', 'tylenol'], activeIngredient: 'Paracetamol', category: 'Analgesic & Antipyretic', approvedUses: ['Temporary relief of fever and mild-to-moderate pain.'], precautions: ['Avoid duplicate paracetamol products; consult doctor for liver conditions.'], warnings: ['Exceeding recommended amounts can cause serious liver damage.'], commonSideEffects: ['Rare skin rash or allergic reaction.'], source: 'MedlinePlus / WHO Model Formulary', sourceUrl: 'https://medlineplus.gov/druginfo/meds/a681004.html' },
    { genericName: 'Ibuprofen', brandAliases: ['brufen', 'advil', 'motrin', 'combiflam'], activeIngredient: 'Ibuprofen', category: 'NSAID Pain & Swelling Reliever', approvedUses: ['Pain, swelling, headache, and fever relief.'], precautions: ['Take with food/milk; ask doctor if you have ulcers or kidney disease.'], warnings: ['May increase stomach bleeding risk.'], commonSideEffects: ['Upset stomach', 'Heartburn', 'Mild dizziness'], source: 'MedlinePlus Drug Information', sourceUrl: 'https://medlineplus.gov/druginfo/meds/a682159.html' },
    { genericName: 'Amoxicillin', brandAliases: ['mox', 'novamox', 'amoxil', 'augmentin'], activeIngredient: 'Amoxicillin', category: 'Antibiotic (Penicillin)', approvedUses: ['Prescription-only treatment for bacterial infections.'], precautions: ['Prescription only; disclose penicillin allergies.'], warnings: ['Do not stop early without medical advice.'], commonSideEffects: ['Mild diarrhea', 'Nausea', 'Rash'], source: 'MedlinePlus Drug Information', sourceUrl: 'https://medlineplus.gov/druginfo/meds/a685001.html' },
    { genericName: 'Cetirizine', brandAliases: ['cetrizine', 'cetzine', 'okacet', 'zyrtec', 'alerid'], activeIngredient: 'Cetirizine HCl', category: 'Antihistamine (Allergy Relief)', approvedUses: ['Relief of sneezing, runny nose, itchy eyes, and allergies.'], precautions: ['May cause mild drowsiness.'], warnings: ['Avoid combining with alcohol or sedatives.'], commonSideEffects: ['Drowsiness', 'Dry mouth'], source: 'MedlinePlus Drug Information', sourceUrl: 'https://medlineplus.gov/druginfo/meds/a698026.html' },
    { genericName: 'Omeprazole', brandAliases: ['omez', 'prilosec', 'ocid', 'pantoprazole'], activeIngredient: 'Omeprazole', category: 'Acid Reducer (PPI)', approvedUses: ['Heartburn, acid reflux, GERD, and ulcers.'], precautions: ['Ask doctor before long-term continuous use.'], warnings: ['Seek care for trouble swallowing or persistent dark stools.'], commonSideEffects: ['Headache', 'Mild stomach pain'], source: 'MedlinePlus Drug Information', sourceUrl: 'https://medlineplus.gov/druginfo/meds/a693050.html' },
    { genericName: 'Oral Rehydration Salts (ORS)', brandAliases: ['ors', 'electral', 'pedialyte'], activeIngredient: 'Electrolytes + Glucose', category: 'Fluid & Electrolyte Replacement', approvedUses: ['Helps prevent/treat mild dehydration from diarrhea or heat.'], precautions: ['Mix in exact amount of clean drinking water specified on packet.'], warnings: ['Seek urgent care for severe dehydration signs.'], commonSideEffects: ['Mild bloating if taken too fast.'], source: 'WHO ORS Public Guideline', sourceUrl: 'https://www.who.int/' },
    { genericName: 'Metformin', brandAliases: ['glycomet', 'glucophage', 'cetapin'], activeIngredient: 'Metformin HCl', category: 'Oral Antidiabetic', approvedUses: ['Prescription-only blood sugar management in type 2 diabetes.'], precautions: ['Never change or stop without your doctor.'], warnings: ['Seek urgent care for severe weakness or rapid breathing.'], commonSideEffects: ['Nausea', 'Stomach discomfort'], source: 'MedlinePlus Drug Information', sourceUrl: 'https://medlineplus.gov/druginfo/meds/a696005.html' },
  ];
  for (const m of meds) {
    await MedicineReference.findOneAndUpdate({ genericName: m.genericName }, { $set: m }, { upsert: true });
  }

  const hash = await bcrypt.hash('Password123!', 10);
  const mkUser = (data) => User.findOneAndUpdate({ email: data.email }, { $setOnInsert: { ...data, passwordHash: hash, isDemoAccount: true } }, { upsert: true, new: true });
  await mkUser({ name: 'Admin Kavitha Rao', email: 'admin@carequeue.demo', role: 'admin' });
  const docGen = await mkUser({ name: 'Dr. Ramesh Kumar', email: 'doctor@carequeue.demo', role: 'doctor', departmentId: deptMap.GEN._id, specialty: 'General Physician', roomNumber: 'Room 101' });
  await mkUser({ name: 'Dr. Sneha Patel', email: 'pediatrics@carequeue.demo', role: 'doctor', departmentId: deptMap.PED._id, specialty: 'Pediatrician', roomNumber: 'Room 202' });
  const nurse = await mkUser({ name: 'Nurse Lakshmi Devi', email: 'nurse@carequeue.demo', role: 'nurse', departmentId: deptMap.GEN._id, roomNumber: 'OPD Desk 1' });
  const patient = await mkUser({ name: 'Arjun Sharma (Demo Patient)', email: 'patient@carequeue.demo', role: 'patient', phone: '9800000001' });

  const dateKey = getTodayDateKey();
  if ((await QueueToken.countDocuments({ dateKey })) === 0) {
    const genRows = [
      { seq: 1, name: 'Demo Walk-in 1', status: 'Completed', dur: 7 },
      { seq: 2, name: 'Demo Walk-in 2', status: 'Completed', dur: 9 },
      { seq: 3, name: 'Demo Walk-in 3', status: 'In Consultation', dur: null },
      { seq: 4, name: 'Demo Walk-in 4', status: 'Checked In', dur: null },
      { seq: 5, name: 'Arjun Sharma (Demo Patient)', status: 'Waiting', dur: null, patientId: patient._id },
    ];
    for (const s of genRows) {
      const tokenNumber = `GEN-${String(s.seq).padStart(3, '0')}`;
      await QueueToken.create({
        tokenNumber, sequenceNumber: s.seq, dateKey, departmentId: deptMap.GEN._id,
        patientId: s.patientId || null, patientDisplayName: s.name, visitType: s.patientId ? 'self' : 'walk-in',
        assignedDoctorId: docGen._id, createdByUserId: s.patientId ? s.patientId : nurse._id, status: s.status,
        qrCodeText: JSON.stringify({ app: 'CareQueue', token: tokenNumber, dept: 'GEN', date: dateKey }),
        consultationStartedAt: s.status === 'In Consultation' ? new Date(Date.now() - 3 * 60000) : null,
        completedAt: s.status === 'Completed' ? new Date(Date.now() - 10 * 60000) : null,
        consultationDurationMinutes: s.dur, isDemoData: true,
      });
    }
    await Counter.create({ departmentId: deptMap.GEN._id, dateKey, seq: 5 });
  }
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri('carequeue_demo');
  logger.warn('Running CareQueue in IN-MEMORY DEMO DB mode (data resets when stopped). Use `npm start` with MongoDB for persistence.');
  await connectDB(uri);
  await seedDemo();

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocket(httpServer);

  httpServer.listen(env.PORT, () => {
    logger.info(`CareQueue DEMO server listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    httpServer.close();
    await mongod.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Demo server failed:', err);
  process.exit(1);
});
