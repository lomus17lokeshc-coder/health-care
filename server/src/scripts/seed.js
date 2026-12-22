import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db.js';
import { Department } from '../models/Department.js';
import { User } from '../models/User.js';
import { QueueToken } from '../models/QueueToken.js';
import { Counter } from '../models/Counter.js';
import { MedicineReference } from '../models/MedicineReference.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { getTodayDateKey } from '../services/tokenService.js';

const DEPARTMENTS = [
  {
    name: 'General Medicine (OPD)',
    code: 'GEN',
    description: 'Fever, cough, body ache, blood pressure, sugar checkups, and general consultation.',
    floor: 'Ground Floor',
    roomNumber: 'Room 101',
    avgConsultationMinutes: 8,
    openHours: '08:30 AM - 04:00 PM',
  },
  {
    name: 'Pediatrics (Child Care)',
    code: 'PED',
    description: 'Infant and child illnesses, growth checks, and routine immunizations.',
    floor: 'First Floor',
    roomNumber: 'Room 202',
    avgConsultationMinutes: 10,
    openHours: '09:00 AM - 03:30 PM',
  },
  {
    name: 'Orthopedics (Bone & Joint)',
    code: 'ORT',
    description: 'Joint pain, back pain, fractures, sprains, and mobility consultation.',
    floor: 'First Floor',
    roomNumber: 'Room 206',
    avgConsultationMinutes: 12,
    openHours: '09:00 AM - 02:30 PM',
  },
  {
    name: 'Cardiology (Heart Care)',
    code: 'CAR',
    description: 'Heart checkups, ECG review, hypertension, and cardiac follow-ups.',
    floor: 'Second Floor',
    roomNumber: 'Room 304',
    avgConsultationMinutes: 15,
    openHours: '09:30 AM - 02:00 PM',
  },
];

const MEDICINE_REFERENCES = [
  {
    genericName: 'Paracetamol (Acetaminophen)',
    brandAliases: ['dolo', 'dolo 650', 'crocin', 'calpol', 'tylenol', 'pacimol', 'acetaminophen'],
    activeIngredient: 'Paracetamol (Acetaminophen)',
    category: 'Analgesic & Antipyretic (Pain reliever / Fever reducer)',
    approvedUses: [
      'Temporary relief of fever.',
      'Relief of mild to moderate pain such as headache, toothache, or body aches.',
    ],
    precautions: [
      'Check other cold or flu medicines to avoid taking duplicate paracetamol.',
      'Use caution and ask a doctor if you have liver disease or drink alcohol regularly.',
    ],
    warnings: [
      'Taking more than the recommended amount can cause serious liver damage.',
      'Seek medical help right away if fever persists or worsens with severe symptoms.',
    ],
    commonSideEffects: ['Usually well tolerated at standard directed use; rare skin rash or allergic reaction.'],
    source: 'MedlinePlus / WHO Model Formulary (Public Health Reference)',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a681004.html',
    lastChecked: '2026-12-01',
  },
  {
    genericName: 'Ibuprofen',
    brandAliases: ['brufen', 'advil', 'motrin', 'combiflam', 'ibugesic'],
    activeIngredient: 'Ibuprofen',
    category: 'NSAID (Non-steroidal anti-inflammatory drug)',
    approvedUses: [
      'Relief of pain, swelling, inflammation, headache, dental pain, or menstrual cramps.',
      'Temporary reduction of fever.',
    ],
    precautions: [
      'Usually taken with food or milk to help reduce stomach irritation.',
      'Consult a doctor before use if you have kidney issues, stomach ulcers, asthma, or heart disease.',
    ],
    warnings: [
      'May increase risk of stomach bleeding or ulceration.',
      'Avoid using during late pregnancy unless specifically directed by a doctor.',
    ],
    commonSideEffects: ['Upset stomach', 'Heartburn', 'Mild dizziness', 'Nausea'],
    source: 'MedlinePlus Drug Information (U.S. National Library of Medicine)',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a682159.html',
    lastChecked: '2026-12-01',
  },
  {
    genericName: 'Amoxicillin',
    brandAliases: ['mox', 'novamox', 'amoxil', 'almox', 'augmentin'],
    activeIngredient: 'Amoxicillin',
    category: 'Antibiotic (Penicillin class)',
    approvedUses: [
      'Prescription-only treatment for certain bacterial infections (not viral colds or flu).',
    ],
    precautions: [
      'Prescription medicine: only use when prescribed by a licensed doctor.',
      'Tell your doctor if you have ever had an allergy to penicillin or cephalosporins.',
    ],
    warnings: [
      'Stopping an antibiotic early without medical advice can lead to incomplete treatment and resistance.',
      'Seek urgent care for hives, swelling of the face/throat, or breathing trouble.',
    ],
    commonSideEffects: ['Mild diarrhea', 'Nausea', 'Stomach upset', 'Skin rash'],
    source: 'MedlinePlus Drug Information (U.S. National Library of Medicine)',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a685001.html',
    lastChecked: '2026-12-01',
  },
  {
    genericName: 'Cetirizine',
    brandAliases: ['cetrizine', 'cetzine', 'okacet', 'zyrtec', 'alerid'],
    activeIngredient: 'Cetirizine hydrochloride',
    category: 'Antihistamine (Allergy relief)',
    approvedUses: [
      'Relief of allergy symptoms such as sneezing, runny nose, itchy/watery eyes, or itching.',
    ],
    precautions: [
      'May cause mild drowsiness in some people — use caution while driving or operating machinery.',
      'Ask a doctor before use if you have kidney disease.',
    ],
    warnings: [
      'Avoid combining with alcohol or other sedating medicines without medical advice.',
    ],
    commonSideEffects: ['Drowsiness or tiredness', 'Dry mouth', 'Mild headache'],
    source: 'MedlinePlus Drug Information (U.S. National Library of Medicine)',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a698026.html',
    lastChecked: '2026-12-01',
  },
  {
    genericName: 'Metformin',
    brandAliases: ['glycomet', 'glucophage', 'cetapin', 'obimet'],
    activeIngredient: 'Metformin hydrochloride',
    category: 'Oral Antidiabetic (Biguanide)',
    approvedUses: [
      'Prescription-only medicine used to help manage blood sugar levels in type 2 diabetes alongside diet and exercise.',
    ],
    precautions: [
      'Prescription medicine: never start, stop, or adjust without your doctor.',
      'Inform your doctor before medical scans using contrast dye or if you have kidney/liver problems.',
    ],
    warnings: [
      'Rarely associated with lactic acidosis — seek urgent medical care for severe unusual weakness, vomiting, or rapid breathing.',
    ],
    commonSideEffects: ['Nausea', 'Loose stools', 'Metallic taste', 'Stomach discomfort (often improves with meals)'],
    source: 'MedlinePlus Drug Information (U.S. National Library of Medicine)',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a696005.html',
    lastChecked: '2026-12-01',
  },
  {
    genericName: 'Omeprazole',
    brandAliases: ['omez', 'prilosec', 'ocid', 'pan-d', 'pantoprazole'],
    activeIngredient: 'Omeprazole',
    category: 'Proton Pump Inhibitor (Acid reducer)',
    approvedUses: [
      'Reduces stomach acid for acid reflux, heartburn, GERD, or stomach ulcers as directed.',
    ],
    precautions: [
      'Ask a doctor before long-term continuous use.',
      'See a doctor if you have trouble swallowing, unexplained weight loss, or persistent black stools.',
    ],
    warnings: [
      'Long-term use may affect absorption of certain nutrients (like magnesium or vitamin B12).',
    ],
    commonSideEffects: ['Headache', 'Mild stomach pain', 'Nausea', 'Gas'],
    source: 'MedlinePlus Drug Information (U.S. National Library of Medicine)',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a693050.html',
    lastChecked: '2026-12-01',
  },
  {
    genericName: 'Amlodipine',
    brandAliases: ['amlong', 'stamlo', 'norvasc', 'amlodac'],
    activeIngredient: 'Amlodipine besylate',
    category: 'Calcium Channel Blocker (Blood pressure)',
    approvedUses: [
      'Prescription-only treatment for high blood pressure (hypertension) and certain types of chest pain (angina).',
    ],
    precautions: [
      'Do NOT stop taking blood pressure medicine suddenly without consulting your doctor.',
      'Stand up slowly if you feel dizzy or lightheaded.',
    ],
    warnings: [
      'Seek prompt medical attention for worsening chest pain, severe swelling, or fainting.',
    ],
    commonSideEffects: ['Mild ankle/foot swelling', 'Flushing', 'Headache', 'Dizziness'],
    source: 'MedlinePlus Drug Information (U.S. National Library of Medicine)',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a692044.html',
    lastChecked: '2026-12-01',
  },
  {
    genericName: 'Oral Rehydration Salts (ORS)',
    brandAliases: ['ors', 'electral', 'pedialyte', 'oral rehydration'],
    activeIngredient: 'Sodium chloride, Potassium chloride, Sodium citrate, Glucose',
    category: 'Electrolyte / Fluid Replacement',
    approvedUses: [
      'Helps prevent and treat mild dehydration caused by diarrhea, vomiting, or heat.',
    ],
    precautions: [
      'Always dissolve the packet in the exact amount of clean drinking water stated on the packet.',
      'Use caution if a doctor has restricted your salt, sugar, or fluid intake.',
    ],
    warnings: [
      'Seek urgent hospital care for signs of severe dehydration (no urination, confusion, sunken eyes, persistent vomiting).',
    ],
    commonSideEffects: ['Generally very safe when mixed properly; mild bloating if taken too rapidly.'],
    source: 'WHO Oral Rehydration Salts Public Health Guideline',
    sourceUrl: 'https://www.who.int/',
    lastChecked: '2026-12-01',
  },
  {
    genericName: 'Azithromycin',
    brandAliases: ['azee', 'azithral', 'zithromax', 'azimax'],
    activeIngredient: 'Azithromycin',
    category: 'Antibiotic (Macrolide class)',
    approvedUses: [
      'Prescription-only treatment for specific bacterial infections (does not treat viral infections).',
    ],
    precautions: [
      'Tell your doctor if you have heart rhythm problems, liver disease, or muscle disorders.',
      'Prescription only — do not self-medicate.',
    ],
    warnings: [
      'Report irregular heartbeat, severe diarrhea, or yellowing of eyes/skin to a doctor immediately.',
    ],
    commonSideEffects: ['Diarrhea', 'Nausea', 'Abdominal discomfort'],
    source: 'MedlinePlus Drug Information (U.S. National Library of Medicine)',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a697037.html',
    lastChecked: '2026-12-01',
  },
  {
    genericName: 'Aspirin (Acetylsalicylic Acid)',
    brandAliases: ['ecosprin', 'disprin', 'bayer', 'aspirin'],
    activeIngredient: 'Acetylsalicylic Acid',
    category: 'NSAID / Antiplatelet',
    approvedUses: [
      'Pain/fever relief or doctor-directed low-dose cardiovascular protection in adults.',
    ],
    precautions: [
      'Avoid giving aspirin to children or teenagers with viral illnesses due to Reye syndrome risk.',
      'Check with a doctor if you take blood thinners or have stomach ulcers.',
    ],
    warnings: [
      'Increases bleeding risk. Never start or stop daily low-dose aspirin without medical guidance.',
    ],
    commonSideEffects: ['Stomach irritation', 'Heartburn', 'Easy bruising'],
    source: 'MedlinePlus Drug Information (U.S. National Library of Medicine)',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a682878.html',
    lastChecked: '2026-12-01',
  },
];

async function upsertUser({ name, email, password, role, departmentId = null, specialty = '', roomNumber = '', phone = '' }) {
  const existing = await User.findOne({ email });
  if (existing) return existing;
  const passwordHash = await bcrypt.hash(password, 10);
  return User.create({
    name,
    email,
    phone,
    passwordHash,
    role,
    departmentId,
    specialty,
    roomNumber,
    availabilityStatus: 'Available',
    isDemoAccount: true,
  });
}

async function seed() {
  await connectDB();
  console.log('Seeding CareQueue demo database...');

  await SystemSetting.findOneAndUpdate(
    { key: 'default' },
    {
      $setOnInsert: {
        key: 'default',
        hospitalName: 'CareQueue Community Hospital & OPD',
        hospitalTagline: 'Simple, private, real-time queue care for every patient',
        emergencyHelpline: '108',
        allowWalkInRegistration: true,
        defaultWaitBufferMinutes: 2,
      },
    },
    { upsert: true, new: true }
  );

  const deptMap = {};
  for (const d of DEPARTMENTS) {
    const dept = await Department.findOneAndUpdate(
      { code: d.code },
      { $setOnInsert: d },
      { upsert: true, new: true }
    );
    deptMap[d.code] = dept;
  }

  for (const med of MEDICINE_REFERENCES) {
    await MedicineReference.findOneAndUpdate(
      { genericName: med.genericName },
      { $set: med },
      { upsert: true, new: true }
    );
  }

  // Demo accounts (clearly flagged isDemoAccount: true)
  const admin = await upsertUser({
    name: 'Admin Kavitha Rao',
    email: 'admin@carequeue.demo',
    password: 'Password123!',
    role: 'admin',
  });
  const docGen = await upsertUser({
    name: 'Dr. Ramesh Kumar',
    email: 'doctor@carequeue.demo',
    password: 'Password123!',
    role: 'doctor',
    departmentId: deptMap.GEN._id,
    specialty: 'General Physician',
    roomNumber: 'Room 101',
  });
  await upsertUser({
    name: 'Dr. Sneha Patel',
    email: 'pediatrics@carequeue.demo',
    password: 'Password123!',
    role: 'doctor',
    departmentId: deptMap.PED._id,
    specialty: 'Pediatrician',
    roomNumber: 'Room 202',
  });
  const nurse = await upsertUser({
    name: 'Nurse Lakshmi Devi',
    email: 'nurse@carequeue.demo',
    password: 'Password123!',
    role: 'nurse',
    departmentId: deptMap.GEN._id,
    roomNumber: 'OPD Desk 1',
  });
  const patient = await upsertUser({
    name: 'Arjun Sharma (Demo Patient)',
    email: 'patient@carequeue.demo',
    password: 'Password123!',
    role: 'patient',
    phone: '9800000001',
  });

  // Seed initial demo tokens for today ONLY if none exist yet
  const dateKey = getTodayDateKey();
  const existingToday = await QueueToken.countDocuments({ dateKey });
  if (existingToday === 0) {
    const genSamples = [
      { seq: 1, name: 'Demo Walk-in 1', status: 'Completed', dur: 7 },
      { seq: 2, name: 'Demo Walk-in 2', status: 'Completed', dur: 9 },
      { seq: 3, name: 'Demo Walk-in 3', status: 'In Consultation', dur: null },
      { seq: 4, name: 'Demo Walk-in 4', status: 'Checked In', dur: null },
      { seq: 5, name: 'Arjun Sharma (Demo Patient)', status: 'Waiting', dur: null, patientId: patient._id },
    ];

    for (const s of genSamples) {
      const tokenNumber = `GEN-${String(s.seq).padStart(3, '0')}`;
      await QueueToken.create({
        tokenNumber,
        sequenceNumber: s.seq,
        dateKey,
        departmentId: deptMap.GEN._id,
        patientId: s.patientId || null,
        patientDisplayName: s.name,
        visitType: s.patientId ? 'self' : 'walk-in',
        assignedDoctorId: docGen._id,
        createdByUserId: s.patientId ? s.patientId : nurse._id,
        status: s.status,
        qrCodeText: JSON.stringify({ app: 'CareQueue', token: tokenNumber, dept: 'GEN', date: dateKey }),
        checkedInAt: ['Checked In', 'In Consultation', 'Completed'].includes(s.status) ? new Date() : null,
        consultationStartedAt: s.status === 'In Consultation' ? new Date(Date.now() - 3 * 60000) : null,
        completedAt: s.status === 'Completed' ? new Date(Date.now() - 10 * 60000) : null,
        consultationDurationMinutes: s.dur,
        isDemoData: true,
      });
    }
    await Counter.findOneAndUpdate(
      { departmentId: deptMap.GEN._id, dateKey },
      { $set: { seq: 5 } },
      { upsert: true }
    );

    const pedSamples = [
      { seq: 1, name: 'Demo Child Visit 1', status: 'Called' },
      { seq: 2, name: 'Demo Child Visit 2', status: 'Checked In' },
    ];
    for (const s of pedSamples) {
      const tokenNumber = `PED-${String(s.seq).padStart(3, '0')}`;
      await QueueToken.create({
        tokenNumber,
        sequenceNumber: s.seq,
        dateKey,
        departmentId: deptMap.PED._id,
        patientDisplayName: s.name,
        patientAgeGroup: 'Child',
        visitType: 'walk-in',
        createdByUserId: nurse._id,
        status: s.status,
        qrCodeText: JSON.stringify({ app: 'CareQueue', token: tokenNumber, dept: 'PED', date: dateKey }),
        checkedInAt: new Date(),
        calledAt: s.status === 'Called' ? new Date() : null,
        isDemoData: true,
      });
    }
    await Counter.findOneAndUpdate(
      { departmentId: deptMap.PED._id, dateKey },
      { $set: { seq: 2 } },
      { upsert: true }
    );
  }

  console.log('Seed completed!');
  console.log(`Admin:   ${admin.email} / Password123!`);
  console.log(`Doctor:  ${docGen.email} / Password123!`);
  console.log(`Nurse:   ${nurse.email} / Password123!`);
  console.log(`Patient: ${patient.email} / Password123!`);
  await disconnectDB();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
