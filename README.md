# CareQueue — Privacy-First Smart Hospital Queue Management System

A full-stack, real-time, privacy-first OPD queue management platform built for **busy government OPDs and small private multi-specialty clinics** — designed to be calm, simple, and easy for everyday patients (with **English / हिन्दी / తెలుగు** support).

---

## Key Features
- **Privacy-First by Design:** No Aadhaar required. Public lobby TV (`/display`) displays **only token numbers** (never names, phones, or medical details). Medicine image lookups run in memory and are **not** stored as history.
- **Dual Intake Workflow:** Self-registration & QR tokens for smartphone patients **+** fast Walk-In Registration & printable QR ticket at the **Nurse Desk** for non-smartphone visitors.
- **Atomic Token Generation:** MongoDB atomic `$inc` counters + unique compound indexes prevent duplicate tokens even during simultaneous rush-hour registrations.
- **Real-Time Live Queues (Socket.IO):** Doctor calls (`Call Next`, `Start`, `Complete`, `Skip`) broadcast instantaneously to lobby TVs, nurses, and owning patients with automatic reconnect sync.
- **Controlled Emergency Priority:** Patients or nurses can flag an urgent case, but **only Doctors/Admins** can authorize priority changes — every decision is recorded in the Audit Log.
- **Verified Queue AI Assistant:** Connected to live authenticated database tools (`getPatientToken`, `getDoctorAvailability`, `getDepartmentQueueSummary`, `getAppointmentStatus`). Zero hallucination; optional Gemini API synthesis via `GEMINI_API_KEY`.
- **Safe Medicine Info AI:** Text lookup + local OCR (`tesseract.js`) on validated in-memory images (`JPEG`/`PNG`/`WEBP` + magic-byte checks). Verified against public references (MedlinePlus/WHO + optional openFDA lookup). Never diagnoses or recommends personal dosages.
- **Transparent Wait-Time Estimator:** Returns a time **range** and contributing factors (blended with completed consultations), never fake exact promises.
- **Admin Console:** Department CRUD, staff account management, Chart.js analytics, audit logs, and honest integration status reporting.

---

## Documentation
- [PRD, SRS & Architecture](docs/PRD_SRS_ARCHITECTURE.md)

---

## Quick Start (Zero-Setup Demo Mode — No Local MongoDB Required)

```powershell
# Terminal 1 — Backend (in-memory MongoDB + auto-seeded demo data)
cd "d:\sai 45\server"
npm run demo

# Terminal 2 — Frontend
cd "d:\sai 45\client"
npm run dev
```

Open **http://localhost:5173** in your browser.

> **Note:** `npm run demo` uses `mongodb-memory-server` so data resets when stopped. For persistent production/dev storage, configure `MONGODB_URI` in `server/.env`, run `npm run seed`, and start with `npm start`.

---

## Demo Accounts (Clearly Labelled)
Password for all demo accounts: **`Password123!`**

| Role | Email | Dashboard |
| --- | --- | --- |
| Patient | `patient@carequeue.demo` | `/patient` |
| Doctor | `doctor@carequeue.demo` | `/doctor` |
| Nurse Desk | `nurse@carequeue.demo` | `/nurse` |
| Admin | `admin@carequeue.demo` | `/admin` |
| Public Lobby TV | *(No login required)* | `/display` |

---

## Automated Tests

```powershell
cd "d:\sai 45\server"
npm test
```

Tests verify: health check, authentication, strict RBAC, cross-patient access denial, duplicate token prevention, 8-way concurrent token uniqueness, zero-PII public display, doctor-only emergency approval + audit logging, Queue AI privacy/emergency guardrails, Medicine AI verification + fake upload rejection, and wait-time estimator transparency.

---

## Environment Variables (`server/.env.example`)
- `MONGODB_URI` — MongoDB connection string (local or Atlas)
- `JWT_SECRET` — Minimum 32-char random secret
- `CLIENT_ORIGIN` — Allowed frontend origin for CORS / Socket.IO
- `GEMINI_API_KEY` *(optional)* — Leave blank to use the verified local tool engine
- `ENABLE_OPENFDA_LOOKUP` *(optional)* — `true` enables live public openFDA label fallback
- `SMS_PROVIDER` / `EMAIL_PROVIDER` *(optional)* — Never faked when blank

---

## Known Limitations & Honest Notes
- Wait-time estimates use a transparent baseline formula blended with today’s completed visits (not a clinical ML model trained on real hospital datasets).
- SMS and email gateways are intentionally **not simulated** — configure real provider credentials for external delivery.
- Legal/regulatory compliance (e.g., India's DPDP Act / clinical standards) requires formal review before real patient deployment.
