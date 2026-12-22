import { Router } from 'express';
import { z } from 'zod';
import { Appointment } from '../models/Appointment.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createNotification } from '../services/notificationService.js';
import { createQueueToken, getTodayDateKey } from '../services/tokenService.js';
import { recordAudit } from '../services/auditService.js';

const router = Router();

const bookSchema = z.object({
  departmentId: z.string().min(1, 'Department is required.'),
  doctorId: z.string().optional().nullable(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  timeSlot: z.string().min(3, 'Please choose a time slot.').max(40),
  reasonBrief: z.string().trim().max(160).optional().default(''),
});

router.get('/my', authenticate, authorizeRoles('patient'), async (req, res, next) => {
  try {
    const appointments = await Appointment.find({ patientId: req.user._id })
      .populate('departmentId', 'name code floor roomNumber')
      .populate('doctorId', 'name specialty roomNumber')
      .populate('tokenId', 'tokenNumber status')
      .sort({ scheduledDate: -1, createdAt: -1 })
      .limit(20)
      .lean();
    res.json({ appointments });
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, authorizeRoles('patient'), validateBody(bookSchema), async (req, res, next) => {
  try {
    const { departmentId, doctorId, scheduledDate, timeSlot, reasonBrief } = req.validatedBody;
    const appointment = await Appointment.create({
      patientId: req.user._id,
      departmentId,
      doctorId: doctorId || null,
      scheduledDate,
      timeSlot,
      reasonBrief,
    });

    await createNotification({
      userId: req.user._id,
      title: 'Appointment Booked',
      message: `Appointment booked for ${scheduledDate} (${timeSlot}). Check in on arrival to receive your live queue token.`,
      type: 'appointment',
    });

    await recordAudit({
      actor: req.user,
      action: 'APPOINTMENT_BOOKED',
      targetType: 'Appointment',
      targetId: appointment._id,
      details: { scheduledDate, timeSlot },
      req,
    });

    res.status(201).json({ appointment });
  } catch (err) {
    next(err);
  }
});

// Check in for today's appointment and auto-generate linked token
router.post('/:id/check-in', authenticate, authorizeRoles('patient', 'nurse', 'admin'), async (req, res, next) => {
  try {
    const appt = await Appointment.findById(req.params.id).populate('patientId', 'name phone');
    if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

    if (req.user.role === 'patient' && String(appt.patientId._id) !== String(req.user._id)) {
      return res.status(403).json({ error: 'You can only check in for your own appointment.' });
    }
    if (appt.status !== 'Booked') {
      return res.status(400).json({ error: `Appointment is already ${appt.status}.` });
    }
    if (appt.scheduledDate !== getTodayDateKey()) {
      return res.status(400).json({ error: 'Online check-in is only available on the appointment date.' });
    }

    const { token } = await createQueueToken({
      departmentId: appt.departmentId,
      patientId: appt.patientId._id,
      patientDisplayName: appt.patientId.name,
      patientContactPhone: appt.patientId.phone || '',
      visitType: 'appointment',
      appointmentId: appt._id,
      createdByUserId: req.user._id,
    });

    appt.status = 'Checked In';
    appt.tokenId = token._id;
    await appt.save();

    res.json({ appointment: appt, tokenNumber: token.tokenNumber });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', authenticate, authorizeRoles('patient', 'admin'), async (req, res, next) => {
  try {
    const appt = await Appointment.findById(req.params.id);
    if (!appt) return res.status(404).json({ error: 'Appointment not found.' });
    if (req.user.role === 'patient' && String(appt.patientId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'You can only cancel your own appointment.' });
    }
    if (appt.status !== 'Booked') {
      return res.status(400).json({ error: `Cannot cancel an appointment with status "${appt.status}".` });
    }
    appt.status = 'Cancelled';
    await appt.save();
    res.json({ message: 'Appointment cancelled.', appointment: appt });
  } catch (err) {
    next(err);
  }
});

export default router;
