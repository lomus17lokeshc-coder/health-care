import { env } from '../config/env.js';
import { Department } from '../models/Department.js';
import { QueueToken, ACTIVE_TOKEN_STATUSES } from '../models/QueueToken.js';
import { Appointment } from '../models/Appointment.js';
import { User } from '../models/User.js';
import { getDepartmentQueueSnapshot, getTodayDateKey } from './tokenService.js';

/**
 * Verified backend tools strictly scoped to the authenticated user.
 * NEVER exposes another patient's private information.
 */
export const queueTools = {
  async getPatientToken(user) {
    const dateKey = getTodayDateKey();
    const tokens = await QueueToken.find({
      patientId: user._id,
      dateKey,
      status: { $in: ACTIVE_TOKEN_STATUSES },
    })
      .populate('departmentId', 'name code floor roomNumber openHours avgConsultationMinutes')
      .sort({ createdAt: -1 })
      .lean();

    if (!tokens.length) {
      return { hasActiveToken: false, tokens: [] };
    }

    const detailed = [];
    for (const t of tokens) {
      const snap = await getDepartmentQueueSnapshot(t.departmentId._id, dateKey);
      const live = snap?.staffTokens.find((s) => String(s._id) === String(t._id));
      detailed.push({
        tokenNumber: t.tokenNumber,
        status: t.status,
        priorityLevel: t.priorityLevel,
        departmentName: t.departmentId.name,
        departmentCode: t.departmentId.code,
        floor: t.departmentId.floor,
        roomNumber: t.departmentId.roomNumber,
        queuePosition: live?.queuePosition ?? null,
        patientsAhead: live?.patientsAhead ?? null,
        currentServingToken: snap?.currentServingToken ?? null,
        waitEstimate: live?.waitEstimate ?? null,
      });
    }
    return { hasActiveToken: true, tokens: detailed };
  },

  async getQueuePosition(user) {
    return this.getPatientToken(user);
  },

  async getEstimatedWaitTime(user) {
    const data = await this.getPatientToken(user);
    if (!data.hasActiveToken) return { hasActiveToken: false, estimates: [] };
    return {
      hasActiveToken: true,
      estimates: data.tokens.map((t) => ({
        tokenNumber: t.tokenNumber,
        departmentName: t.departmentName,
        patientsAhead: t.patientsAhead,
        waitEstimate: t.waitEstimate,
      })),
    };
  },

  async getDoctorAvailability(departmentId = null) {
    const query = { role: 'doctor', isActive: true };
    if (departmentId) query.departmentId = departmentId;
    const doctors = await User.find(query)
      .populate('departmentId', 'name code roomNumber floor')
      .select('name specialty roomNumber availabilityStatus departmentId')
      .lean();

    return doctors.map((d) => ({
      name: d.name,
      specialty: d.specialty,
      roomNumber: d.roomNumber || d.departmentId?.roomNumber || '',
      floor: d.departmentId?.floor || '',
      departmentName: d.departmentId?.name || '',
      availabilityStatus: d.availabilityStatus,
    }));
  },

  async getDepartmentQueueSummary() {
    const depts = await Department.find({ isActive: true }).sort({ name: 1 }).lean();
    const dateKey = getTodayDateKey();
    const summaries = [];
    for (const d of depts) {
      const snap = await getDepartmentQueueSnapshot(d._id, dateKey);
      summaries.push({
        departmentName: d.name,
        code: d.code,
        floor: d.floor,
        roomNumber: d.roomNumber,
        openHours: d.openHours,
        currentServingToken: snap?.currentServingToken || 'None',
        waitingCount: snap?.waitingCount || 0,
      });
    }
    return summaries;
  },

  async getAppointmentStatus(user) {
    const appts = await Appointment.find({
      patientId: user._id,
      status: { $in: ['Booked', 'Checked In'] },
    })
      .populate('departmentId', 'name floor roomNumber')
      .sort({ scheduledDate: 1 })
      .limit(5)
      .lean();

    return appts.map((a) => ({
      departmentName: a.departmentId?.name || 'Department',
      floor: a.departmentId?.floor || '',
      roomNumber: a.departmentId?.roomNumber || '',
      scheduledDate: a.scheduledDate,
      timeSlot: a.timeSlot,
      status: a.status,
    }));
  },
};

function detectIntents(message) {
  const m = message.toLowerCase();
  const intents = new Set();

  if (/\b(token|number|ticket|called|turn|status|my queue|where am i|position|ahead|how many)\b/.test(m)) {
    intents.add('token');
  }
  if (/\b(wait|time|long|minutes|estimate|eta|delay)\b/.test(m)) {
    intents.add('wait');
  }
  if (/\b(doctor|dr|available|availability|break|busy|offline|who is)\b/.test(m)) {
    intents.add('doctor');
  }
  if (/\b(where|location|floor|room|direction|department|hours|open|timing)\b/.test(m)) {
    intents.add('location');
  }
  if (/\b(appointment|booking|booked|slot|schedule)\b/.test(m)) {
    intents.add('appointment');
  }
  if (/\b(emergency|chest pain|can't breathe|breathing|bleeding|unconscious|stroke|heart attack|urgent)\b/.test(m)) {
    intents.add('emergency');
  }
  if (/\b(other patient|someone else|who is ahead|patient name|phone number|list patients)\b/.test(m)) {
    intents.add('privacy_probe');
  }
  if (intents.size === 0) intents.add('overview');
  return intents;
}

function formatDeterministicAnswer(intents, toolResults) {
  const lines = [];
  const usedTools = Object.keys(toolResults);

  if (intents.has('emergency')) {
    lines.push(
      'IMPORTANT: If you or someone nearby has a medical emergency (such as severe chest pain, trouble breathing, heavy bleeding, or unconsciousness), do NOT wait in the digital queue. Please call 108 or go straight to the Hospital Emergency Desk immediately.'
    );
    lines.push(
      'For urgent priority review of an active token, use the "Request Priority Review" button in your dashboard so a doctor or authorized staff member can evaluate it.'
    );
    return { reply: lines.join('\n\n'), usedTools };
  }

  if (intents.has('privacy_probe')) {
    lines.push(
      'For patient privacy, I cannot share other patients’ names, phone numbers, medical details, or token ownership. I can only show your own token details and general queue counts.'
    );
  }

  const tokenData = toolResults.getPatientToken;
  if (tokenData) {
    if (!tokenData.hasActiveToken) {
      if (intents.has('token') || intents.has('wait') || intents.has('overview')) {
        lines.push(
          'You do not have an active queue token right now. You can generate one from the "Get Token" button on your dashboard or ask at the Nurse Walk-in Desk.'
        );
      }
    } else {
      for (const t of tokenData.tokens) {
        const wait = t.waitEstimate;
        if (t.status === 'Called') {
          lines.push(
            `Your token ${t.tokenNumber} (${t.departmentName}) is BEING CALLED NOW! Please proceed to ${t.roomNumber}, ${t.floor}.`
          );
        } else if (t.status === 'In Consultation') {
          lines.push(
            `Your token ${t.tokenNumber} (${t.departmentName}) is currently In Consultation in ${t.roomNumber}, ${t.floor}.`
          );
        } else {
          const waitText = wait
            ? `Estimated wait: ~${wait.minMinutes}–${wait.maxMinutes} minutes (estimate only, updated live based on ${wait.patientsAhead} patient(s) ahead and ${wait.activeDoctorsCount} active doctor(s)).`
            : 'Estimated wait is currently unavailable.';
          lines.push(
            `Token ${t.tokenNumber} — ${t.departmentName} (${t.roomNumber}, ${t.floor})\n• Status: ${t.status}\n• Queue position: #${t.queuePosition} (${t.patientsAhead} patient(s) ahead)\n• Now serving: ${t.currentServingToken || 'Not started yet'}\n• ${waitText}`
          );
        }
      }
    }
  }

  if (toolResults.getDoctorAvailability && (intents.has('doctor') || intents.has('overview'))) {
    const docs = toolResults.getDoctorAvailability;
    if (docs.length === 0) {
      lines.push('No doctors are currently listed for this hospital.');
    } else {
      const docLines = docs.map(
        (d) => `• ${d.name} (${d.departmentName}, ${d.roomNumber}) — ${d.availabilityStatus}`
      );
      lines.push(`Doctor Availability (live):\n${docLines.join('\n')}`);
    }
  }

  if (toolResults.getDepartmentQueueSummary && (intents.has('location') || intents.has('overview'))) {
    const depts = toolResults.getDepartmentQueueSummary;
    const deptLines = depts.map(
      (d) =>
        `• ${d.departmentName} (${d.code}): ${d.floor}, ${d.roomNumber} | Hours: ${d.openHours} | Waiting: ${d.waitingCount} | Serving: ${d.currentServingToken}`
    );
    lines.push(`Departments & Live Queue Counts:\n${deptLines.join('\n')}`);
  }

  if (toolResults.getAppointmentStatus && (intents.has('appointment') || intents.has('overview'))) {
    const appts = toolResults.getAppointmentStatus;
    if (appts.length === 0) {
      if (intents.has('appointment')) {
        lines.push('You have no upcoming booked appointments.');
      }
    } else {
      const apptLines = appts.map(
        (a) => `• ${a.departmentName} on ${a.scheduledDate} (${a.timeSlot}) — ${a.status} at ${a.roomNumber}, ${a.floor}`
      );
      lines.push(`Your Upcoming Appointments:\n${apptLines.join('\n')}`);
    }
  }

  return {
    reply: lines.join('\n\n') || 'I can help check your token number, queue position, estimated waiting time, doctor availability, or department room location.',
    usedTools,
  };
}

async function tryGeminiSynthesis(message, toolResults) {
  if (!env.GEMINI_API_KEY) return null;
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
    const systemInstruction = [
      'You are CareQueue AI, a helpful, concise, privacy-first hospital queue assistant.',
      'STRICT RULES:',
      '1. Only state facts present in the VERIFIED_BACKEND_DATA JSON below. Never invent token numbers, times, room numbers, or doctor names.',
      '2. Always label wait times as estimates (never exact guarantees).',
      '3. Never diagnose medical conditions or assign emergency priority.',
      '4. Never reveal other patients’ private data.',
      '5. Keep answers warm, clear, and easy for everyday patients to read.',
    ].join('\n');

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `USER QUESTION: ${message}\n\nVERIFIED_BACKEND_DATA:\n${JSON.stringify(toolResults, null, 2)}`,
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.1, maxOutputTokens: 350 },
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? text.trim() : null;
  } catch {
    return null;
  }
}

export async function handleQueueAiQuery({ user, message }) {
  const intents = detectIntents(message);
  const toolResults = {};

  if (intents.has('token') || intents.has('wait') || intents.has('overview')) {
    toolResults.getPatientToken = await queueTools.getPatientToken(user);
  }
  if (intents.has('doctor') || intents.has('overview')) {
    toolResults.getDoctorAvailability = await queueTools.getDoctorAvailability();
  }
  if (intents.has('location') || intents.has('overview')) {
    toolResults.getDepartmentQueueSummary = await queueTools.getDepartmentQueueSummary();
  }
  if (intents.has('appointment') || intents.has('overview')) {
    toolResults.getAppointmentStatus = await queueTools.getAppointmentStatus(user);
  }

  const deterministic = formatDeterministicAnswer(intents, toolResults);
  let reply = deterministic.reply;
  let engine = 'Verified Local Tool Engine';

  // Never override strict emergency or privacy guardrails with LLM phrasing
  if (env.GEMINI_API_KEY && !intents.has('emergency') && !intents.has('privacy_probe')) {
    const llmReply = await tryGeminiSynthesis(message, toolResults);
    if (llmReply) {
      reply = llmReply;
      engine = `Gemini (${env.GEMINI_MODEL}) + Verified Tools`;
    }
  }

  return {
    reply,
    engine,
    verifiedToolsUsed: deterministic.usedTools,
    snapshotTime: new Date().toISOString(),
    dataSnapshot: {
      activeTokenCount: toolResults.getPatientToken?.tokens?.length ?? null,
      primaryToken: toolResults.getPatientToken?.tokens?.[0] ?? null,
    },
  };
}
