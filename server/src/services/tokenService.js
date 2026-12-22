import QRCode from 'qrcode';
import { Counter } from '../models/Counter.js';
import { Department } from '../models/Department.js';
import { QueueToken, ACTIVE_TOKEN_STATUSES } from '../models/QueueToken.js';
import { User } from '../models/User.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { estimateWaitTime } from './waitTimeService.js';
import { createNotification } from './notificationService.js';
import { emitPublicQueueUpdate, emitStaffQueueUpdate, emitToUser } from './socketService.js';

export function getTodayDateKey() {
  // Use local ISO date in YYYY-MM-DD (IST-friendly if server runs locally)
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function getSystemBufferMinutes() {
  const s = await SystemSetting.findOne({ key: 'default' }).lean();
  return s?.defaultWaitBufferMinutes ?? 2;
}

/**
 * Atomic, race-condition-safe daily token generator.
 */
export async function generateNextTokenNumber(department, dateKey) {
  const counter = await Counter.findOneAndUpdate(
    { departmentId: department._id, dateKey },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const seq = counter.seq;
  const tokenNumber = `${department.code}-${String(seq).padStart(3, '0')}`;
  return { seq, tokenNumber };
}

export async function buildQrDataUrl(qrCodeText) {
  return QRCode.toDataURL(qrCodeText, {
    width: 240,
    margin: 2,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
}

export async function getDepartmentQueueSnapshot(departmentId, dateKey = getTodayDateKey()) {
  const department = await Department.findById(departmentId).lean();
  if (!department) return null;

  const [tokens, doctors, completedToday, bufferMinutes] = await Promise.all([
    QueueToken.find({
      departmentId,
      dateKey,
      status: { $in: ACTIVE_TOKEN_STATUSES },
    })
      .sort({ priorityRank: -1, sequenceNumber: 1 })
      .lean(),
    User.find({ departmentId, role: 'doctor', isActive: true })
      .select('name specialty roomNumber availabilityStatus')
      .lean(),
    QueueToken.find({
      departmentId,
      dateKey,
      status: 'Completed',
      consultationDurationMinutes: { $ne: null },
    })
      .select('consultationDurationMinutes')
      .lean(),
    getSystemBufferMinutes(),
  ]);

  const historicalDurations = completedToday.map((t) => t.consultationDurationMinutes);
  const activeDoctorsCount = doctors.filter((d) => ['Available', 'Busy'].includes(d.availabilityStatus)).length || 1;
  const doctorsOnBreakCount = doctors.filter((d) => d.availabilityStatus === 'Break').length;

  const currentInConsultation = tokens.find((t) => t.status === 'In Consultation');
  const currentCalled = tokens.find((t) => t.status === 'Called');
  const elapsedMin = currentInConsultation?.consultationStartedAt
    ? Math.max(0, Math.round((Date.now() - new Date(currentInConsultation.consultationStartedAt).getTime()) / 60000))
    : 0;

  // Ordered waiting/checked-in tokens ahead
  const waitingList = tokens.filter((t) => ['Waiting', 'Checked In'].includes(t.status));
  const activeOrder = [
    ...(currentInConsultation ? [currentInConsultation] : []),
    ...(currentCalled ? [currentCalled] : []),
    ...waitingList,
  ];

  // Track position and estimate for every active token
  const enrichedTokens = activeOrder.map((t, index) => {
    const isNow = t.status === 'In Consultation' || t.status === 'Called';
    const aheadTokens = activeOrder.slice(0, index);
    const emergencyAheadCount = aheadTokens.filter((a) => a.priorityLevel === 'emergency').length;
    const estimate = isNow
      ? {
          estimatedMinutes: 0,
          minMinutes: 0,
          maxMinutes: 2,
          patientsAhead: 0,
          effectiveAvgMinutes: department.avgConsultationMinutes,
          activeDoctorsCount,
          confidenceLabel: 'Now serving',
          method: 'Transparent baseline formula',
          factors: [t.status === 'Called' ? 'Your token is being called now. Please proceed to the room.' : 'Consultation is currently in progress.'],
          updatedAt: new Date().toISOString(),
        }
      : estimateWaitTime({
          patientsAhead: index,
          avgConsultationMinutes: department.avgConsultationMinutes,
          historicalDurations,
          activeDoctorsCount,
          doctorsOnBreakCount,
          emergencyAheadCount,
          inConsultationElapsedMinutes: elapsedMin,
          bufferMinutes,
        });

    return {
      ...t,
      queuePosition: index + 1,
      patientsAhead: isNow ? 0 : index,
      waitEstimate: estimate,
    };
  });

  // Strict privacy projection for public displays: ZERO names, ZERO phone numbers, ZERO staff notes
  const publicTokens = enrichedTokens.map((t) => ({
    tokenNumber: t.tokenNumber,
    status: t.status,
    priorityLevel: t.priorityLevel,
    queuePosition: t.queuePosition,
    patientsAhead: t.patientsAhead,
    estimatedWaitMinutes: t.waitEstimate.estimatedMinutes,
    minWaitMinutes: t.waitEstimate.minMinutes,
    maxWaitMinutes: t.waitEstimate.maxMinutes,
  }));

  const currentServingToken = currentInConsultation?.tokenNumber || currentCalled?.tokenNumber || null;

  return {
    department: {
      id: department._id,
      name: department.name,
      code: department.code,
      description: department.description,
      floor: department.floor,
      roomNumber: department.roomNumber,
      avgConsultationMinutes: department.avgConsultationMinutes,
      openHours: department.openHours,
    },
    dateKey,
    doctors: doctors.map((d) => ({
      id: d._id,
      name: d.name,
      specialty: d.specialty,
      roomNumber: d.roomNumber,
      availabilityStatus: d.availabilityStatus,
    })),
    currentServingToken,
    waitingCount: waitingList.length,
    totalActiveCount: enrichedTokens.length,
    completedTodayCount: completedToday.length,
    publicTokens,
    staffTokens: enrichedTokens,
    updatedAt: new Date().toISOString(),
  };
}

export async function broadcastDepartmentQueue(departmentId, dateKey = getTodayDateKey()) {
  const snapshot = await getDepartmentQueueSnapshot(departmentId, dateKey);
  if (!snapshot) return null;

  emitPublicQueueUpdate(departmentId, {
    department: snapshot.department,
    currentServingToken: snapshot.currentServingToken,
    waitingCount: snapshot.waitingCount,
    totalActiveCount: snapshot.totalActiveCount,
    completedTodayCount: snapshot.completedTodayCount,
    publicTokens: snapshot.publicTokens,
    doctors: snapshot.doctors,
    updatedAt: snapshot.updatedAt,
  });

  emitStaffQueueUpdate(departmentId, snapshot);

  // Push personal token updates ONLY to the owning authenticated patient
  for (const t of snapshot.staffTokens) {
    if (t.patientId) {
      emitToUser(String(t.patientId), 'token:updated', {
        tokenId: String(t._id),
        tokenNumber: t.tokenNumber,
        status: t.status,
        queuePosition: t.queuePosition,
        patientsAhead: t.patientsAhead,
        waitEstimate: t.waitEstimate,
        priorityLevel: t.priorityLevel,
        updatedAt: snapshot.updatedAt,
      });
    }
  }

  return snapshot;
}

export async function createQueueToken({
  departmentId,
  patientId = null,
  patientDisplayName,
  patientAgeGroup = 'Unspecified',
  patientContactPhone = '',
  visitType = 'self',
  appointmentId = null,
  createdByUserId = null,
  staffNote = '',
  isDemoData = false,
}) {
  const department = await Department.findById(departmentId);
  if (!department || !department.isActive) {
    const err = new Error('Selected department was not found or is inactive.');
    err.statusCode = 404;
    throw err;
  }

  const dateKey = getTodayDateKey();

  // Check duplicate active token for registered patient in same department today
  if (patientId) {
    const existing = await QueueToken.findOne({
      patientId,
      departmentId: department._id,
      dateKey,
      status: { $in: ACTIVE_TOKEN_STATUSES },
    });
    if (existing) {
      const err = new Error(`You already have an active token (${existing.tokenNumber}) in ${department.name} today.`);
      err.statusCode = 409;
      err.existingToken = existing;
      throw err;
    }
  }

  const { seq, tokenNumber } = await generateNextTokenNumber(department, dateKey);
  const qrCodeText = JSON.stringify({
    app: 'CareQueue',
    token: tokenNumber,
    dept: department.code,
    date: dateKey,
  });

  const token = await QueueToken.create({
    tokenNumber,
    sequenceNumber: seq,
    dateKey,
    departmentId: department._id,
    patientId,
    patientDisplayName,
    patientAgeGroup,
    patientContactPhone,
    visitType,
    appointmentId,
    createdByUserId,
    status: visitType === 'walk-in' ? 'Checked In' : 'Waiting',
    checkedInAt: visitType === 'walk-in' ? new Date() : null,
    qrCodeText,
    staffNote,
    isDemoData,
  });

  if (patientId) {
    await createNotification({
      userId: patientId,
      title: `Token ${tokenNumber} Issued`,
      message: `Your token for ${department.name} (${department.roomNumber}) is ${tokenNumber}. Track your turn live anytime.`,
      type: 'token',
      relatedTokenId: token._id,
    });
  }

  await broadcastDepartmentQueue(department._id, dateKey);
  return { token, department };
}
