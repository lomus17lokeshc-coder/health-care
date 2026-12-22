import { Router } from 'express';
import { z } from 'zod';
import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { QueueToken, ACTIVE_TOKEN_STATUSES } from '../models/QueueToken.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { broadcastDepartmentQueue } from '../services/tokenService.js';
import { createNotification } from '../services/notificationService.js';
import { emitEmergencyUpdate } from '../services/socketService.js';
import { recordAudit } from '../services/auditService.js';

const router = Router();

const createEmergencySchema = z.object({
  tokenId: z.string().optional().nullable(),
  departmentId: z.string().min(1, 'Department is required.'),
  category: z
    .enum(['urgent_pain', 'breathing_difficulty', 'high_fever_child', 'injury_bleeding', 'elderly_distress', 'other'])
    .optional()
    .default('other'),
  description: z.string().trim().min(5, 'Please briefly describe the urgent concern.').max(400),
});

const reviewEmergencySchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  reviewNote: z.string().trim().max(300).optional().default(''),
});

// Raise a priority review request (NEVER auto-promotes queue order without doctor/admin review)
router.post('/', authenticate, validateBody(createEmergencySchema), async (req, res, next) => {
  try {
    const { tokenId, departmentId, category, description } = req.validatedBody;
    let linkedToken = null;
    if (tokenId) {
      linkedToken = await QueueToken.findById(tokenId);
      if (!linkedToken) return res.status(404).json({ error: 'Referenced token not found.' });
      const isOwner = linkedToken.patientId && String(linkedToken.patientId) === String(req.user._id);
      const isStaff = ['doctor', 'nurse', 'admin'].includes(req.user.role);
      if (!isOwner && !isStaff) {
        return res.status(403).json({ error: 'You cannot request priority for another patient’s token.' });
      }
    }

    const request = await EmergencyRequest.create({
      tokenId: linkedToken?._id || null,
      departmentId,
      requestedBy: req.user._id,
      patientNamePrivate: linkedToken?.patientDisplayName || req.user.name,
      category,
      description,
      status: 'Pending',
    });

    await recordAudit({
      actor: req.user,
      action: 'EMERGENCY_REQUEST_RAISED',
      targetType: 'EmergencyRequest',
      targetId: request._id,
      details: { tokenNumber: linkedToken?.tokenNumber || null, category },
      req,
    });

    emitEmergencyUpdate({ id: request._id, status: 'Pending', departmentId, createdAt: request.createdAt });

    res.status(201).json({
      request,
      safetyMessage:
        'Your priority review request was sent to authorized clinical staff. For life-threatening emergencies, do NOT wait for the queue — call 108 or go directly to the Emergency Room.',
    });
  } catch (err) {
    next(err);
  }
});

// Staff: list emergency requests (patients cannot see other people's emergency requests)
router.get('/', authenticate, authorizeRoles('doctor', 'nurse', 'admin'), async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.departmentId) filter.departmentId = req.query.departmentId;

    const requests = await EmergencyRequest.find(filter)
      .populate('tokenId', 'tokenNumber status priorityLevel')
      .populate('departmentId', 'name code roomNumber')
      .populate('requestedBy', 'name role')
      .populate('reviewedBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ requests });
  } catch (err) {
    next(err);
  }
});

// ONLY Doctor or Admin can authorize emergency priority change
router.post('/:id/review', authenticate, authorizeRoles('doctor', 'admin'), validateBody(reviewEmergencySchema), async (req, res, next) => {
  try {
    const emergencyReq = await EmergencyRequest.findById(req.params.id);
    if (!emergencyReq) return res.status(404).json({ error: 'Emergency request not found.' });
    if (emergencyReq.status !== 'Pending') {
      return res.status(400).json({ error: `Request has already been ${emergencyReq.status}.` });
    }

    const { decision, reviewNote } = req.validatedBody;
    emergencyReq.status = decision;
    emergencyReq.reviewedBy = req.user._id;
    emergencyReq.reviewNote = reviewNote;
    emergencyReq.reviewedAt = new Date();
    await emergencyReq.save();

    if (emergencyReq.tokenId && decision === 'Approved') {
      const token = await QueueToken.findById(emergencyReq.tokenId);
      if (token && ACTIVE_TOKEN_STATUSES.includes(token.status)) {
        token.priorityLevel = 'emergency';
        token.priorityRank = 100;
        token.priorityApprovedBy = req.user._id;
        token.priorityReason = reviewNote || emergencyReq.category;
        await token.save();

        if (token.patientId) {
          await createNotification({
            userId: token.patientId,
            title: `Priority Approved — ${token.tokenNumber}`,
            message: 'A doctor approved urgent priority for your token. Please follow staff directions.',
            type: 'emergency',
            relatedTokenId: token._id,
          });
        }

        // Notify waiting patients with registered accounts that an emergency caused a brief shift
        const affected = await QueueToken.find({
          departmentId: token.departmentId,
          dateKey: token.dateKey,
          status: { $in: ['Waiting', 'Checked In'] },
          _id: { $ne: token._id },
          patientId: { $ne: null },
        }).select('patientId');

        for (const a of affected) {
          await createNotification({
            userId: a.patientId,
            title: 'Queue Timing Updated',
            message: 'An authorized urgent case was prioritized in your department. Your estimated waiting time has been refreshed.',
            type: 'emergency',
          });
        }

        await broadcastDepartmentQueue(token.departmentId, token.dateKey);
      }
    } else if (emergencyReq.tokenId && decision === 'Rejected') {
      const token = await QueueToken.findById(emergencyReq.tokenId);
      if (token?.patientId) {
        await createNotification({
          userId: token.patientId,
          title: 'Priority Request Reviewed',
          message: `Your priority request for ${token.tokenNumber} was reviewed by clinical staff and kept in normal queue order. ${reviewNote || ''}`.trim(),
          type: 'queue',
          relatedTokenId: token._id,
        });
      }
    }

    await recordAudit({
      actor: req.user,
      action: decision === 'Approved' ? 'EMERGENCY_PRIORITY_APPROVED' : 'EMERGENCY_PRIORITY_REJECTED',
      targetType: 'EmergencyRequest',
      targetId: emergencyReq._id,
      details: { decision, reviewNote, tokenId: emergencyReq.tokenId },
      req,
    });

    emitEmergencyUpdate({ id: emergencyReq._id, status: decision, departmentId: emergencyReq.departmentId });
    res.json({ request: emergencyReq });
  } catch (err) {
    next(err);
  }
});

export default router;
