import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Department } from '../models/Department.js';
import { User } from '../models/User.js';
import { QueueToken, ACTIVE_TOKEN_STATUSES } from '../models/QueueToken.js';
import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { AuditLog } from '../models/AuditLog.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { env } from '../config/env.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { getTodayDateKey } from '../services/tokenService.js';
import { recordAudit } from '../services/auditService.js';

const router = Router();

router.use(authenticate, authorizeRoles('admin'));

const deptSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(8).toUpperCase(),
  description: z.string().trim().max(240).optional().default(''),
  floor: z.string().trim().max(60).optional().default('Ground Floor'),
  roomNumber: z.string().trim().max(40).optional().default('Room 101'),
  avgConsultationMinutes: z.coerce.number().min(3).max(60).optional().default(10),
  openHours: z.string().trim().max(60).optional().default('08:30 AM - 04:00 PM'),
  isActive: z.boolean().optional().default(true),
});

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  role: z.enum(['doctor', 'nurse', 'admin']),
  departmentId: z.string().optional().nullable(),
  specialty: z.string().trim().max(80).optional().default(''),
  roomNumber: z.string().trim().max(40).optional().default(''),
});

const settingsSchema = z.object({
  hospitalName: z.string().trim().min(2).max(120).optional(),
  hospitalTagline: z.string().trim().max(180).optional(),
  emergencyHelpline: z.string().trim().min(2).max(20).optional(),
  allowWalkInRegistration: z.boolean().optional(),
  defaultWaitBufferMinutes: z.coerce.number().min(0).max(30).optional(),
});

router.get('/overview', async (_req, res, next) => {
  try {
    const today = getTodayDateKey();
    const [departments, todayTokens, pendingEmergencies, userCounts] = await Promise.all([
      Department.find({}).sort({ name: 1 }).lean(),
      QueueToken.find({ dateKey: today }).lean(),
      EmergencyRequest.countDocuments({ status: 'Pending' }),
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    ]);

    const statusCounts = {
      Waiting: 0,
      'Checked In': 0,
      Called: 0,
      'In Consultation': 0,
      Completed: 0,
      Skipped: 0,
      Cancelled: 0,
    };
    const perDept = {};
    for (const d of departments) {
      perDept[String(d._id)] = {
        departmentId: d._id,
        name: d.name,
        code: d.code,
        active: 0,
        completed: 0,
        avgDurationMinutes: d.avgConsultationMinutes,
        _durSum: 0,
        _durCount: 0,
      };
    }

    for (const t of todayTokens) {
      statusCounts[t.status] = (statusCounts[t.status] || 0) + 1;
      const bucket = perDept[String(t.departmentId)];
      if (bucket) {
        if (ACTIVE_TOKEN_STATUSES.includes(t.status)) bucket.active += 1;
        if (t.status === 'Completed') {
          bucket.completed += 1;
          if (t.consultationDurationMinutes) {
            bucket._durSum += t.consultationDurationMinutes;
            bucket._durCount += 1;
          }
        }
      }
    }

    const departmentStats = Object.values(perDept).map(({ _durSum, _durCount, ...rest }) => ({
      ...rest,
      avgDurationMinutes: _durCount > 0 ? Math.round(_durSum / _durCount) : rest.avgDurationMinutes,
    }));

    const rolesMap = Object.fromEntries(userCounts.map((u) => [u._id, u.count]));

    res.json({
      dateKey: today,
      totalTokensToday: todayTokens.length,
      activeTokensNow: todayTokens.filter((t) => ACTIVE_TOKEN_STATUSES.includes(t.status)).length,
      completedToday: statusCounts.Completed,
      pendingEmergencies,
      statusCounts,
      departmentStats,
      userCounts: rolesMap,
      integrations: {
        geminiConfigured: Boolean(env.GEMINI_API_KEY),
        openFdaLookupEnabled: env.ENABLE_OPENFDA_LOOKUP,
        smsProvider: env.SMS_PROVIDER || 'Not configured (in-app notifications active)',
        emailProvider: env.EMAIL_PROVIDER || 'Not configured (in-app notifications active)',
      },
    });
  } catch (err) {
    next(err);
  }
});

// Departments CRUD
router.get('/departments', async (_req, res, next) => {
  try {
    const departments = await Department.find({}).sort({ name: 1 }).lean();
    res.json({ departments });
  } catch (err) {
    next(err);
  }
});

router.post('/departments', validateBody(deptSchema), async (req, res, next) => {
  try {
    const dept = await Department.create(req.validatedBody);
    await recordAudit({ actor: req.user, action: 'DEPARTMENT_CREATED', targetType: 'Department', targetId: dept._id, details: { code: dept.code }, req });
    res.status(201).json({ department: dept });
  } catch (err) {
    next(err);
  }
});

router.put('/departments/:id', validateBody(deptSchema.partial()), async (req, res, next) => {
  try {
    const dept = await Department.findByIdAndUpdate(req.params.id, { $set: req.validatedBody }, { new: true });
    if (!dept) return res.status(404).json({ error: 'Department not found.' });
    await recordAudit({ actor: req.user, action: 'DEPARTMENT_UPDATED', targetType: 'Department', targetId: dept._id, details: req.validatedBody, req });
    res.json({ department: dept });
  } catch (err) {
    next(err);
  }
});

// Users management
router.get('/users', async (_req, res, next) => {
  try {
    const users = await User.find({})
      .populate('departmentId', 'name code')
      .sort({ role: 1, name: 1 })
      .lean();
    res.json({
      users: users.map((u) => ({
        id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        department: u.departmentId,
        specialty: u.specialty,
        roomNumber: u.roomNumber,
        availabilityStatus: u.availabilityStatus,
        isActive: u.isActive,
        isDemoAccount: u.isDemoAccount,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/users', validateBody(createStaffSchema), async (req, res, next) => {
  try {
    const { name, email, password, role, departmentId, specialty, roomNumber } = req.validatedBody;
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ error: 'Email already exists.' });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role,
      departmentId: departmentId || null,
      specialty,
      roomNumber,
    });
    await recordAudit({ actor: req.user, action: 'STAFF_ACCOUNT_CREATED', targetType: 'User', targetId: user._id, details: { role, email }, req });
    res.status(201).json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

router.put('/users/:id/toggle', async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (String(user._id) === String(req.user._id)) {
      return res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
    }
    user.isActive = !user.isActive;
    await user.save();
    await recordAudit({ actor: req.user, action: 'USER_STATUS_TOGGLED', targetType: 'User', targetId: user._id, details: { isActive: user.isActive }, req });
    res.json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// Audit logs
router.get('/audit-logs', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 50));
    const logs = await AuditLog.find({}).sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

// Settings
router.get('/settings', async (_req, res, next) => {
  try {
    const settings = await SystemSetting.findOneAndUpdate(
      { key: 'default' },
      { $setOnInsert: { key: 'default' } },
      { upsert: true, new: true }
    ).lean();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', validateBody(settingsSchema), async (req, res, next) => {
  try {
    const settings = await SystemSetting.findOneAndUpdate(
      { key: 'default' },
      { $set: req.validatedBody },
      { upsert: true, new: true }
    ).lean();
    await recordAudit({ actor: req.user, action: 'SYSTEM_SETTINGS_UPDATED', targetType: 'SystemSetting', targetId: 'default', details: req.validatedBody, req });
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

export default router;
