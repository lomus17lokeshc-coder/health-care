# CareQueue — Privacy-First Smart Hospital Queue Management System with AI Agents

> **A simple, privacy-first, real-time hospital OPD queue platform built for busy government hospitals and small private multi-specialty clinics — easy enough for everyday patients to use.**

---

## About This Project

Waiting in hospital outpatient departments (OPDs) is often stressful and confusing: patients do not know their turn, stand in crowded corridors, and have to repeatedly ask staff how long it will take. At the same time, writing patient names on public boards hurts patient privacy.

**CareQueue** solves this with a clean, integrated full-stack system connecting **Patients**, **Doctors**, **Nurses**, **Hospital Admins**, and a **Public Waiting-Room TV Display** in real time:

- **For Everyday Patients:** Register in seconds without Aadhaar, select a department, get a unique digital **QR token**, and track your live turn & estimated wait-time range in **English, हिन्दी (Hindi), or తెలుగు (Telugu)**.
- **For Walk-In Visitors (Without Smartphones):** Nurses register walk-in patients from the **Nurse Desk** and immediately generate/print a QR token ticket.
- **For Doctors:** Manage the live department queue (`Call Next`, `Start Consultation`, `Complete`, `Skip`), toggle availability (`Available` / `Busy` / `Break` / `Offline`), and review/authorize emergency priority requests.
- **For Lobby Waiting Areas:** A dedicated **Public TV Display (`/display`)** updates live via Socket.IO and shows **only token numbers** (e.g., `GEN-003`, `GEN-004`) — **never** patient names, phone numbers, or medical details.
- **For Hospital Admins:** Manage departments and staff accounts, view Chart.js analytics, inspect security/operational **audit logs**, and see honest integration status for AI, SMS, and email services.

---

## Core Features

| Feature | What It Does |
| --- | --- |
| **Atomic Token Generation** | MongoDB atomic `$inc` counters + unique compound indexes prevent duplicate tokens even during simultaneous rush-hour registrations. |
| **Real-Time Live Queue** | Socket.IO broadcasts doctor calls, completions, and priority updates instantly with automatic reconnect sync. |
| **Controlled Emergency Priority** | Patients or nurses can raise an urgent request, but **only authorized Doctors or Admins** can approve priority queue changes — every action is logged in the Audit Log. Critical emergencies are routed straight to **108 / ER Desk**. |
| **Queue AI Assistant** | Answers patient questions (*"What is my token?"*, *"How long is my wait?"*, *"Is my doctor available?"*) using real, authenticated backend database tools. Refuses privacy probes and routes emergency symptoms to 108. |
| **Medicine Info AI (with OCR)** | Accepts a typed medicine name or a medicine pack photo (`JPEG`/`PNG`/`WEBP`, validated via magic bytes in memory). Extracts text via local **Tesseract OCR** and checks curated public health references (MedlinePlus / WHO + optional openFDA lookup). Never diagnoses, never recommends personal dosages, and never guesses unknown medicines. |
| **Transparent Wait-Time Estimator** | Computes an estimated waiting-time **range** and lists contributing factors (patients ahead, active doctors, recent completed visit durations, emergency cases) — never promises an exact time. |
| **Role-Based Security** | JWT + bcrypt authentication with strict server-side RBAC, Zod input validation, rate limiting, Helmet headers, CORS controls, and cross-patient ownership checks. |

---

## Privacy-First Design

- **No Aadhaar required** for ordinary OPD queue registration.
- **Zero PII on public screens** (`/display` and `/api/queue/public` expose only token numbers, statuses, and wait-time ranges).
- **No medicine search history saved** — uploaded medicine photos are processed in memory and discarded.
- **Minimal operational data** separated from sensitive medical information.

---

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Axios, Socket.IO Client, Chart.js, Lucide Icons
- **Backend:** Node.js, Express.js, Socket.IO, MongoDB + Mongoose, JWT, bcryptjs, Zod, Multer v2 (in-memory), Helmet, Express Rate Limit, QRCode
- **AI & OCR:** Verified backend tool-calling Queue AI (+ optional Gemini API via `GEMINI_API_KEY`), local Tesseract.js OCR, MedlinePlus/WHO curated references (+ optional openFDA API)
- **Testing:** Vitest, Supertest, MongoDB Memory Server

---

## Project Structure

```text
health-care/
├── client/                  # React + Vite + Tailwind frontend (Patient, Doctor, Nurse, Admin, Lobby TV)
├── server/                  # Node.js + Express + Socket.IO backend
│   └── src/
│       ├── config/          # Environment validation, DB connection, redacted logger
│       ├── middleware/      # JWT auth, RBAC, Zod validation, rate limit, image upload security
│       ├── models/          # Mongoose schemas & unique/partial indexes
│       ├── routes/          # REST API routes (auth, queue, appointments, emergency, AI, admin)
│       ├── services/        # Atomic tokens, wait-time estimator, Socket.IO, Queue AI, Medicine AI
│       ├── scripts/         # Persistent seed script + zero-setup in-memory demo launcher
│       └── tests/           # Automated Vitest + Supertest integration & security tests
└── docs/
    └── PRD_SRS_ARCHITECTURE.md  # PRD, SRS, architecture diagram, ER diagram & risk analysis
```

---

## Quick Start (Zero-Setup Demo Mode)

No local MongoDB installation is required to run the demo:

```powershell
# Terminal 1 — Start backend (in-memory MongoDB + auto-seeded demo data)
cd server
npm install
npm run demo

# Terminal 2 — Start frontend
cd client
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.
- Lobby TV Display: **http://localhost:5173/display**
- Backend Health Check: **http://localhost:5000/api/health**

> **Persistent Database Mode:** Set `MONGODB_URI` in `server/.env` (copy from `server/.env.example`), run `npm run seed`, and start with `npm start`.

---

## Demo Accounts (Labelled Demo Data)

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
cd server
npm test
```

Covers: health check, authentication & role-escalation blocking, server-side RBAC, cross-patient access denial, duplicate active token prevention, 8-way concurrent token uniqueness, zero-PII public display, doctor-only emergency approval + audit logs, Queue AI privacy/emergency guardrails, Medicine AI verification + fake image rejection, and wait-time estimator ranges.

---

## Environment Variables (`server/.env.example`)

- `MONGODB_URI` — MongoDB connection string (local or Atlas)
- `JWT_SECRET` — Strong random secret (min 16 chars; 32+ recommended)
- `CLIENT_ORIGIN` — Allowed frontend origin for CORS & Socket.IO
- `GEMINI_API_KEY` *(optional)* — Leave empty to use the verified local tool engine
- `ENABLE_OPENFDA_LOOKUP` *(optional)* — Enables public openFDA label fallback
- `SMS_PROVIDER` / `EMAIL_PROVIDER` *(optional)* — Not faked when unconfigured

---

## Known Limitations & Honest Notes

- **In-memory demo mode** resets data when `npm run demo` stops; use a real MongoDB instance for persistence.
- **Wait-time estimates** use a transparent baseline formula blended with today's completed visits (not a clinical ML model trained on real hospital datasets).
- **SMS/Email alerts** are intentionally not simulated — real provider credentials are required for external delivery.
- **Compliance:** Legal and regulatory review (e.g., India's DPDP Act and clinical guidelines) is required before production hospital deployment.

---

## Documentation

- [PRD, SRS, Architecture & ER Diagram](docs/PRD_SRS_ARCHITECTURE.md)
