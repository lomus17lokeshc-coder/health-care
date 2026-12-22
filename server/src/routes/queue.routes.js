import { Router } from 'express';
import { z } from 'zod';
import { Department } from '../models/Department.js';
import { QueueToken, ACTIVE_TOKEN_STATUSES } from '../models/QueueToken.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  broadcastDepartmentQueue,
  buildQrDataUrl,
  createQueueToken,
  getDepartmentQueueSnapshot,
  getTodayDateKey,
} from '../services/tokenService.js';
import { createNotification } from '../services/notificationService.js';
import { recordAudit } from '../services/auditService.js';

const router = Router();

const createSelfTokenSchema = z.object({
  departmentId: z.string().min(1, 'Please select a department.'),
  ageGroup: z.enum(['Child', 'Adult', 'Senior', 'Unspecified']).optional().default('Unspecified'),
});

const walkInSchema = z.object({
  departmentId: z.string().min(1, 'Department is required.'),
  patientName: z.string().trim().min(2, 'Patient name is required.').max(100),
  ageGroup: z.enum(['Child', 'Adult', 'Senior', 'Unspecified']).optional().default('Unspecified'),
  phone: z.string().trim().max(20).optional().default(''),
  staffNote: z.string().trim().max(240).optional().default(''),
});

const statusUpdateSchema = z.object({
  status: z.enum(['Waiting', 'Checked In', 'Called', 'In Consultation', 'Completed', 'Skipped', 'Cancelled']),
  staffNote: z.string().trim().max(240).optional(),
});

const doctorAvailabilitySchema = z.object({
  availabilityStatus: z.enum(['Available', 'Busy', 'Break', 'Offline']),
});

/**
 * PUBLIC LOBBY DISPLAY ENDPOINT — STRICTLY ZERO PII
 * Returns only token numbers, statuses, queue counts, and estimated wait ranges.
 */
router.get('/public', async (_req, res, next) => {
  try {
    const [departments, settings] = await Promise.all([
      Department.find({ isActive: true }).sort({ name: 1 }).lean(),
      SystemSetting.findOne({ key: 'default' }).lean(),
    ]);

    const boards = [];
    for (const d of departments) {
      const snap = await getDepartmentQueueSnapshot(d._id);
      if (snap) {
        boards.push({
          department: snap.department,
          doctors: snap.doctors,
          currentServingToken: snap.currentServingToken,
          waitingCount: snap.waitingCount,
          totalActiveCount: snap.totalActiveCount,
          completedTodayCount: snap.completedTodayCount,
          publicTokens: snap.publicTokens,
          updatedAt: snap.updatedAt,
        });
      }
    }

    res.json({
      hospitalName: settings?.hospitalName || 'CareQueue Community Hospital & OPD',
      emergencyHelpline: settings?.emergencyHelpline || '108',
      boards,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// Patient: own tokens (active + recent history)
router.get('/my-tokens', authenticate, authorizeRoles('patient'), async (req, res, next) => {
  try {
    const dateKey = getTodayDateKey();
    const tokens = await QueueToken.find({ patientId: req.user._id })
      .populate('departmentId', 'name code floor roomNumber openHours avgConsultationMinutes')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const snapCache = new Map();
    const enriched = [];
    for (const t of tokens) {
      const deptId = String(t.departmentId?._id || t.departmentId);
      let liveInfo = null;
      if (t.dateKey === dateKey && ACTIVE_TOKEN_STATUSES.includes(t.status)) {
        if (!snapCache.has(deptId)) {
          snapCache.set(deptId, await getDepartmentQueueSnapshot(deptId, dateKey));
        }
        const snap = snapCache.get(deptId);
        const found = snap?.staffTokens.find((s) => String(s._id) === String(t._id));
        if (found) {
          liveInfo = {
            queuePosition: found.queuePosition,
            patientsAhead: found.patientsAhead,
            currentServingToken: snap.currentServingToken,
            waitEstimate: found.waitEstimate,
          };
        }
      }
      const qrDataUrl = ACTIVE_TOKEN_STATUSES.includes(t.status) ? await buildQrDataUrl(t.qrCodeText) : null;
      enriched.push({
        id: t._id,
        tokenNumber: t.tokenNumber,
        dateKey: t.dateKey,
        status: t.status,
        visitType: t.visitType,
        priorityLevel: t.priorityLevel,
        department: t.departmentId,
        qrDataUrl,
        liveInfo,
        createdAt: t.createdAt,
        completedAt: t.completedAt,
      });
    }

    res.json({ tokens: enriched });
  } catch (err) {
    next(err);
  }
});

// Patient: view single token (strict ownership check!)
router.get('/tokens/:id', authenticate, async (req, res, next) => {
  try {
    const token = await QueueToken.findById(req.params.id)
      .populate('departmentId', 'name code floor roomNumber openHours avgConsultationMinutes')
      .lean();
    if (!token) return res.status(404).json({ error: 'Token not found.' });

    const isOwner = token.patientId && String(token.patientId) === String(req.user._id);
    const isStaff = ['doctor', 'nurse', 'admin'].includes(req.user.role);
    if (!isOwner && !isStaff) {
      return res.status(403).json({ error: 'You are not authorized to view this token.' });
    }

    let liveInfo = null;
    if (ACTIVE_TOKEN_STATUSES.includes(token.status)) {
      const snap = await getDepartmentQueueSnapshot(token.departmentId._id, token.dateKey);
      const found = snap?.staffTokens.find((s) => String(s._id) === String(token._id));
      if (found) {
        liveInfo = {
          queuePosition: found.queuePosition,
          patientsAhead: found.patientsAhead,
          currentServingToken: snap.currentServingToken,
          waitEstimate: found.waitEstimate,
        };
      }
    }

    const qrDataUrl = await buildQrDataUrl(token.qrCodeText);
    res.json({
      token: {
        id: token._id,
        tokenNumber: token.tokenNumber,
        dateKey: token.dateKey,
        status: token.status,
        visitType: token.visitType,
        priorityLevel: token.priorityLevel,
        patientDisplayName: isStaff || isOwner ? token.patientDisplayName : undefined,
        department: token.departmentId,
        qrDataUrl,
        liveInfo,
        createdAt: token.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Patient: generate self token
router.post('/tokens', authenticate, authorizeRoles('patient'), validateBody(createSelfTokenSchema), async (req, res, next) => {
  try {
    const { departmentId, ageGroup } = req.validatedBody;
    const { token, department } = await createQueueToken({
      departmentId,
      patientId: req.user._id,
      patientDisplayName: req.user.name,
      patientAgeGroup: ageGroup,
      patientContactPhone: req.user.phone || '',
      visitType: 'self',
      createdByUserId: req.user._id,
    });

    await recordAudit({
      actor: req.user,
      action: 'TOKEN_CREATED_SELF',
      targetType: 'QueueToken',
      targetId: token._id,
      details: { tokenNumber: token.tokenNumber, departmentCode: department.code },
      req,
    });

    const qrDataUrl = await buildQrDataUrl(token.qrCodeText);
    res.status(201).json({
      token: {
        id: token._id,
        tokenNumber: token.tokenNumber,
        status: token.status,
        dateKey: token.dateKey,
        department: {
          id: department._id,
          name: department.name,
          code: department.code,
          floor: department.floor,
          roomNumber: department.roomNumber,
        },
        qrDataUrl,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Patient: cancel own token
router.post('/tokens/:id/cancel', authenticate, authorizeRoles('patient'), async (req, res, next) => {
  try {
    const token = await QueueToken.findById(req.params.id);
    if (!token) return res.status(404).json({ error: 'Token not found.' });
    if (!token.patientId || String(token.patientId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'You can only cancel your own token.' });
    }
    if (!['Waiting', 'Checked In', 'Called'].includes(token.status)) {
      return res.status(400).json({ error: `Cannot cancel a token with status "${token.status}".` });
    }

    token.status = 'Cancelled';
    await token.save();
    await broadcastDepartmentQueue(token.departmentId, token.dateKey);

    await recordAudit({
      actor: req.user,
      action: 'TOKEN_CANCELLED_BY_PATIENT',
      targetType: 'QueueToken',
      targetId: token._id,
      details: { tokenNumber: token.tokenNumber },
      req,
    });

    res.json({ message: `Token ${token.tokenNumber} cancelled.`, status: token.status });
  } catch (err) {
    next(err);
  }
});

// Staff: full department queue snapshot
router.get('/department/:deptId', authenticate, authorizeRoles('doctor', 'nurse', 'admin'), async (req, res, next) => {
  try {
    const snap = await getDepartmentQueueSnapshot(req.params.deptId);
    if (!snap) return res.status(404).json({ error: 'Department not found.' });

    const today = getTodayDateKey();
    const recentClosed = await QueueToken.find({
      departmentId: req.params.deptId,
      dateKey: today,
      status: { $in: ['Completed', 'Skipped', 'Cancelled'] },
    })
      .sort({ updatedAt: -1 })
      .limit(15)
      .lean();

    res.json({ ...snap, recentClosed });
  } catch (err) {
    next(err);
  }
});

// Nurse/Admin: register walk-in patient
router.post('/walk-in', authenticate, authorizeRoles('nurse', 'admin'), validateBody(walkInSchema), async (req, res, next) => {
  try {
    const settings = await SystemSetting.findOne({ key: 'default' }).lean();
    if (settings && settings.allowWalkInRegistration === false) {
      return res.status(403).json({ error: 'Walk-in registration is currently paused by Admin.' });
    }

    const { departmentId, patientName, ageGroup, phone, staffNote } = req.validatedBody;
    const { token, department } = await createQueueToken({
      departmentId,
      patientId: null,
      patientDisplayName: patientName,
      patientAgeGroup: ageGroup,
      patientContactPhone: phone,
      visitType: 'walk-in',
      createdByUserId: req.user._id,
      staffNote,
    });

    await recordAudit({
      actor: req.user,
      action: 'WALKIN_TOKEN_CREATED',
      targetType: 'QueueToken',
      targetId: token._id,
      details: { tokenNumber: token.tokenNumber, departmentCode: department.code },
      req,
    });

    const qrDataUrl = await buildQrDataUrl(token.qrCodeText);
    res.status(201).json({
      token: {
        id: token._id,
        tokenNumber: token.tokenNumber,
        patientDisplayName: token.patientDisplayName,
        status: token.status,
        department: { id: department._id, name: department.name, code: department.code, roomNumber: department.roomNumber },
        qrDataUrl,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Staff: call next patient in department
router.post('/department/:deptId/call-next', authenticate, authorizeRoles('doctor', 'nurse', 'admin'), async (req, res, next) => {
  try {
    const deptId = req.params.deptId;
    const dateKey = getTodayDateKey();

    // Auto-check if someone is currently Called — move next Waiting/Checked In token forward
    const nextToken = await QueueToken.findOne({
      departmentId: deptId,
      dateKey,
      status: { $in: ['Checked In', 'Waiting'] },
    }).sort({ priorityRank: -1, sequenceNumber: 1 });

    if (!nextToken) {
      return res.status(404).json({ error: 'No patients are waiting in this department right now.' });
    }

    nextToken.status = 'Called';
    nextToken.calledAt = new Date();
    if (req.user.role === 'doctor') {
      nextToken.assignedDoctorId = req.user._id;
    }
    await nextToken.save();

    if (nextToken.patientId) {
      await createNotification({
        userId: nextToken.patientId,
        title: `Token ${nextToken.tokenNumber} — Your Turn Now!`,
        message: 'The doctor is ready for you. Please proceed to the consultation room immediately.',
        type: 'called',
        relatedTokenId: nextToken._id,
      });
    }

    await recordAudit({
      actor: req.user,
      action: 'TOKEN_CALLED',
      targetType: 'QueueToken',
      targetId: nextToken._id,
      details: { tokenNumber: nextToken.tokenNumber, priorityLevel: nextToken.priorityLevel },
      req,
    });

    const snapshot = await broadcastDepartmentQueue(deptId, dateKey);
    res.json({ calledToken: nextToken, snapshot });
  } catch (err) {
    next(err);
  }
});

// Staff: update token status (Check In, Start Consultation, Complete, Skip, Cancel)
router.post('/tokens/:id/status', authenticate, authorizeRoles('doctor', 'nurse', 'admin'), validateBody(statusUpdateSchema), async (req, res, next) => {
  try {
    const token = await QueueToken.findById(req.params.id);
    if (!token) return res.status(404).json({ error: 'Token not found.' });

    const { status, staffNote } = req.validatedBody;
    token.status = status;
    if (staffNote !== undefined) token.staffNote = staffNote;

    if (status === 'Checked In' && !token.checkedInAt) token.checkedInAt = new Date();
    if (status === 'Called') token.calledAt = new Date();
    if (status === 'In Consultation') {
      if (!token.consultationStartedAt) token.consultationStartedAt = new Date();
      if (req.user.role === 'doctor') token.assignedDoctorId = req.user._id;
    }
    if (status === 'Completed') {
      token.completedAt = new Date();
      const start = token.consultationStartedAt || token.calledAt || token.createdAt;
      const mins = Math.max(2, Math.min(90, Math.round((token.completedAt.getTime() - new Date(start).getTime()) / 60000)));
      token.consultationDurationMinutes = mins;
    }

    await token.save();

    if (token.patientId) {
      const msgMap = {
        'Checked In': `You are checked in for token ${token.tokenNumber}.`,
        Called: `Token ${token.tokenNumber} is being called! Please proceed to the room.`,
        'In Consultation': `Consultation started for token ${token.tokenNumber}.`,
        Completed: `Consultation completed for token ${token.tokenNumber}. Thank you for visiting!`,
        Skipped: `Token ${token.tokenNumber} was marked absent/skipped. Please speak with the Nurse Desk if you arrived late.`,
        Cancelled: `Token ${token.tokenNumber} has been cancelled.`,
      };
      if (msgMap[status]) {
        await createNotification({
          userId: token.patientId,
          title: `Token ${token.tokenNumber}: ${status}`,
          message: msgMap[status],
          type: status === 'Called' ? 'called' : 'queue',
          relatedTokenId: token._id,
        });
      }
    }

    await recordAudit({
      actor: req.user,
      action: 'TOKEN_STATUS_UPDATED',
      targetType: 'QueueToken',
      targetId: token._id,
      details: { tokenNumber: token.tokenNumber, newStatus: status },
      req,
    });

    const snapshot = await broadcastDepartmentQueue(token.departmentId, token.dateKey);
    res.json({ token, snapshot });
  } catch (err) {
    next(err);
  }
});

// Doctor: update own availability status
router.put('/doctor/availability', authenticate, authorizeRoles('doctor'), validateBody(doctorAvailabilitySchema), async (req, res, next) => {
  try {
    req.user.availabilityStatus = req.validatedBody.availabilityStatus;
    await req.user.save();

    await recordAudit({
      actor: req.user,
      action: 'DOCTOR_AVAILABILITY_CHANGED',
      targetType: 'User',
      targetId: req.user._id,
      details: { availabilityStatus: req.user.availabilityStatus },
      req,
    });

    if (req.user.departmentId) {
      await broadcastDepartmentQueue(req.user.departmentId);
    }
    res.json({ user: req.user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

export default router;
