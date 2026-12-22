/**
 * Transparent baseline waiting-time estimator.
 * Never claims exact wait times or fabricated ML accuracy.
 */
export function estimateWaitTime({
  patientsAhead = 0,
  avgConsultationMinutes = 10,
  historicalDurations = [],
  activeDoctorsCount = 1,
  doctorsOnBreakCount = 0,
  emergencyAheadCount = 0,
  inConsultationElapsedMinutes = 0,
  bufferMinutes = 2,
}) {
  const validHistory = historicalDurations.filter((d) => typeof d === 'number' && d >= 2 && d <= 90);
  const effectiveAvg =
    validHistory.length >= 3
      ? Math.round(
          0.6 * (validHistory.reduce((sum, n) => sum + n, 0) / validHistory.length) +
            0.4 * avgConsultationMinutes
        )
      : avgConsultationMinutes;

  const effectiveDoctors = Math.max(1, activeDoctorsCount);
  const workloadAhead = Math.max(0, patientsAhead);

  let rawMinutes = (workloadAhead * effectiveAvg) / effectiveDoctors;
  if (workloadAhead > 0 && inConsultationElapsedMinutes > 0) {
    const remainingCurrent = Math.max(1, effectiveAvg - inConsultationElapsedMinutes);
    rawMinutes = rawMinutes - Math.min(effectiveAvg, inConsultationElapsedMinutes) * (1 / effectiveDoctors);
    rawMinutes = Math.max(remainingCurrent / effectiveDoctors, rawMinutes);
  }

  let delayAdjustment = 0;
  const factors = [];

  if (workloadAhead === 0) {
    factors.push('No patients are currently waiting ahead of this token.');
  } else {
    factors.push(`${workloadAhead} patient(s) ahead in queue.`);
  }

  if (validHistory.length >= 3) {
    factors.push(`Blended with ${validHistory.length} recent completed consultations (avg ~${effectiveAvg} min/patient).`);
  } else {
    factors.push(`Using department baseline of ~${effectiveAvg} min/patient (not enough completed visits today for historical blending).`);
  }

  factors.push(`${effectiveDoctors} doctor(s) currently active in this department.`);

  if (doctorsOnBreakCount > 0 && activeDoctorsCount <= 1) {
    delayAdjustment += 8;
    factors.push(`Doctor break/reduced staffing adds an estimated ~8 min buffer.`);
  }

  if (emergencyAheadCount > 0) {
    delayAdjustment += emergencyAheadCount * 3;
    factors.push(`${emergencyAheadCount} authorized priority/emergency case(s) ahead.`);
  }

  const estimatedMinutes = Math.max(0, Math.round(rawMinutes + delayAdjustment + (workloadAhead > 0 ? bufferMinutes : 0)));
  const spread = workloadAhead === 0 ? 3 : Math.max(4, Math.round(estimatedMinutes * 0.25));
  const minMinutes = Math.max(0, estimatedMinutes - spread);
  const maxMinutes = estimatedMinutes + spread;

  return {
    estimatedMinutes,
    minMinutes,
    maxMinutes,
    effectiveAvgMinutes: effectiveAvg,
    activeDoctorsCount: effectiveDoctors,
    patientsAhead: workloadAhead,
    confidenceLabel: validHistory.length >= 5 ? 'Moderate (blended baseline)' : 'Baseline estimate',
    method: 'Transparent baseline formula (not a clinical ML guarantee)',
    factors,
    updatedAt: new Date().toISOString(),
  };
}
