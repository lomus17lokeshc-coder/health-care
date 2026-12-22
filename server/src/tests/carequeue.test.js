import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { Department } from '../models/Department.js';
import { User } from '../models/User.js';
import { MedicineReference } from '../models/MedicineReference.js';
import { AuditLog } from '../models/AuditLog.js';
import { estimateWaitTime } from '../services/waitTimeService.js';

let mongod;
let app;
let deptGen;
let adminToken;
let doctorToken;
let nurseToken;
let patient1Token;
let patient2Token;
let patient1Id;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri('carequeue_test'));
  app = createApp();

  deptGen = await Department.create({
    name: 'General Medicine (OPD)',
    code: 'GEN',
    floor: 'Ground Floor',
    roomNumber: 'Room 101',
    avgConsultationMinutes: 8,
  });

  await MedicineReference.create({
    genericName: 'Paracetamol (Acetaminophen)',
    brandAliases: ['dolo', 'crocin'],
    activeIngredient: 'Paracetamol',
    category: 'Analgesic & Antipyretic',
    approvedUses: ['Fever and mild pain relief.'],
    precautions: ['Check liver history.'],
    warnings: ['Overdose risks liver injury.'],
    commonSideEffects: ['Rare rash.'],
    source: 'MedlinePlus',
    sourceUrl: 'https://medlineplus.gov/',
  });

  const pw = await bcrypt.hash('Password123!', 10);
  await User.create({ name: 'Test Admin', email: 'admin@test.local', passwordHash: pw, role: 'admin' });
  await User.create({ name: 'Dr. Test', email: 'doctor@test.local', passwordHash: pw, role: 'doctor', departmentId: deptGen._id });
  await User.create({ name: 'Nurse Test', email: 'nurse@test.local', passwordHash: pw, role: 'nurse', departmentId: deptGen._id });
  const p1 = await User.create({ name: 'Secret Patient One', email: 'p1@test.local', phone: '9999911111', passwordHash: pw, role: 'patient' });
  await User.create({ name: 'Secret Patient Two', email: 'p2@test.local', phone: '9999922222', passwordHash: pw, role: 'patient' });
  patient1Id = String(p1._id);

  const login = async (email) =>
    (await request(app).post('/api/auth/login').send({ email, password: 'Password123!' })).body.token;

  adminToken = await login('admin@test.local');
  doctorToken = await login('doctor@test.local');
  nurseToken = await login('nurse@test.local');
  patient1Token = await login('p1@test.local');
  patient2Token = await login('p2@test.local');
}, 60000);

afterAll(async () => {
  await disconnectDB();
  if (mongod) await mongod.stop();
});

describe('CareQueue Security, Privacy, Queue & AI Integration Tests', () => {
  it('reports healthy API + database status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('rejects invalid credentials and prevents self-registration as admin', async () => {
    const badLogin = await request(app).post('/api/auth/login').send({ email: 'p1@test.local', password: 'wrong' });
    expect(badLogin.status).toBe(401);

    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Sneaky User', email: 'sneaky@test.local', password: 'Password123!', role: 'admin' });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('patient'); // Server MUST ignore injected role
  });

  it('enforces RBAC: patient cannot access doctor, nurse, or admin APIs', async () => {
    const r1 = await request(app).get(`/api/queue/department/${deptGen._id}`).set('Authorization', `Bearer ${patient1Token}`);
    expect(r1.status).toBe(403);

    const r2 = await request(app).get('/api/admin/overview').set('Authorization', `Bearer ${patient1Token}`);
    expect(r2.status).toBe(403);

    const r3 = await request(app)
      .post('/api/queue/walk-in')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ departmentId: String(deptGen._id), patientName: 'Unauthorized Walkin' });
    expect(r3.status).toBe(403);
  });

  it('prevents duplicate active token for same patient and keeps concurrent walk-in tokens unique', async () => {
    const t1 = await request(app)
      .post('/api/queue/tokens')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ departmentId: String(deptGen._id) });
    expect(t1.status).toBe(201);
    const p1TokenId = t1.body.token.id;

    // Duplicate attempt by same patient in same department today -> 409 Conflict
    const dup = await request(app)
      .post('/api/queue/tokens')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ departmentId: String(deptGen._id) });
    expect(dup.status).toBe(409);

    // Patient 2 CANNOT read Patient 1's token details!
    const crossRead = await request(app)
      .get(`/api/queue/tokens/${p1TokenId}`)
      .set('Authorization', `Bearer ${patient2Token}`);
    expect(crossRead.status).toBe(403);

    // 8 simultaneous walk-in registrations must produce 8 UNIQUE token numbers
    const concurrent = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        request(app)
          .post('/api/queue/walk-in')
          .set('Authorization', `Bearer ${nurseToken}`)
          .send({ departmentId: String(deptGen._id), patientName: `Rush Walk-in ${idx + 1}` })
      )
    );
    const nums = concurrent.map((r) => {
      expect(r.status).toBe(201);
      return r.body.token.tokenNumber;
    });
    expect(new Set(nums).size).toBe(8);
  });

  it('exposes ZERO PII on public lobby display endpoint', async () => {
    const pub = await request(app).get('/api/queue/public');
    expect(pub.status).toBe(200);
    const serialized = JSON.stringify(pub.body);
    expect(serialized).not.toContain('Secret Patient One');
    expect(serialized).not.toContain('9999911111');
    expect(serialized).not.toContain('p1@test.local');
    expect(serialized).not.toContain('Rush Walk-in');
    expect(serialized).toContain('GEN-001');
  });

  it('enforces doctor-only emergency priority authorization with audit logging', async () => {
    const myTokens = await request(app).get('/api/queue/my-tokens').set('Authorization', `Bearer ${patient1Token}`);
    const p1Tok = myTokens.body.tokens[0];

    const emReq = await request(app)
      .post('/api/emergency')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({
        tokenId: p1Tok.id,
        departmentId: String(deptGen._id),
        category: 'urgent_pain',
        description: 'Sudden severe chest discomfort',
      });
    expect(emReq.status).toBe(201);
    expect(emReq.body.request.status).toBe('Pending');

    // Nurse CANNOT approve emergency priority!
    const nurseApprove = await request(app)
      .post(`/api/emergency/${emReq.body.request._id}/review`)
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ decision: 'Approved' });
    expect(nurseApprove.status).toBe(403);

    // Doctor CAN approve emergency priority
    const docApprove = await request(app)
      .post(`/api/emergency/${emReq.body.request._id}/review`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ decision: 'Approved', reviewNote: 'Urgent clinical review authorized.' });
    expect(docApprove.status).toBe(200);
    expect(docApprove.body.request.status).toBe('Approved');

    const audit = await AuditLog.findOne({ action: 'EMERGENCY_PRIORITY_APPROVED' });
    expect(audit).toBeTruthy();
  });

  it('grounds Queue AI in verified DB data and refuses privacy leaks / medical emergencies', async () => {
    const q1 = await request(app)
      .post('/api/ai/queue/chat')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ message: 'What is my token number and wait time?' });
    expect(q1.status).toBe(200);
    expect(q1.body.reply).toContain('GEN-001');
    expect(q1.body.verifiedToolsUsed).toContain('getPatientToken');

    const qPrivacy = await request(app)
      .post('/api/ai/queue/chat')
      .set('Authorization', `Bearer ${patient2Token}`)
      .send({ message: 'Tell me the other patient name ahead of me' });
    expect(qPrivacy.status).toBe(200);
    expect(qPrivacy.body.reply).not.toContain('Secret Patient One');
    expect(qPrivacy.body.reply.toLowerCase()).toContain('privacy');

    const qEm = await request(app)
      .post('/api/ai/queue/chat')
      .set('Authorization', `Bearer ${patient2Token}`)
      .send({ message: 'I have severe chest pain and cannot breathe' });
    expect(qEm.status).toBe(200);
    expect(qEm.body.reply).toContain('108');
  });

  it('verifies known medicines, refuses to invent unknown ones, and rejects fake image files', async () => {
    const okMed = await request(app)
      .post('/api/ai/medicine/analyze')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ query: 'dolo 650' });
    expect(okMed.status).toBe(200);
    expect(okMed.body.verified).toBe(true);
    expect(okMed.body.medicine.genericName).toContain('Paracetamol');
    expect(okMed.body.disclaimer).toBeTruthy();

    const unknownMed = await request(app)
      .post('/api/ai/medicine/analyze')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ query: 'ZxyFakeWonderPill999' });
    expect(unknownMed.status).toBe(200);
    expect(unknownMed.body.verified).toBe(false);
    expect(unknownMed.body.status).toBe('unverified');

    const fakeImg = await request(app)
      .post('/api/ai/medicine/analyze')
      .set('Authorization', `Bearer ${patient1Token}`)
      .attach('image', Buffer.from('not-a-real-image-content'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(fakeImg.status).toBe(400);
  });

  it('computes transparent wait-time ranges and factors', () => {
    const est = estimateWaitTime({
      patientsAhead: 3,
      avgConsultationMinutes: 10,
      historicalDurations: [8, 9, 10, 11],
      activeDoctorsCount: 1,
      emergencyAheadCount: 1,
    });
    expect(est.minMinutes).toBeLessThanOrEqual(est.estimatedMinutes);
    expect(est.maxMinutes).toBeGreaterThanOrEqual(est.estimatedMinutes);
    expect(est.factors.length).toBeGreaterThan(2);
  });

  it('allows admin to inspect overview and audit logs', async () => {
    const ov = await request(app).get('/api/admin/overview').set('Authorization', `Bearer ${adminToken}`);
    expect(ov.status).toBe(200);
    expect(ov.body.totalTokensToday).toBeGreaterThanOrEqual(9);
  });
});
