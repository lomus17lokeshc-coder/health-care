# PRD, SRS & System Architecture
## CareQueue — Privacy-First Smart Hospital Queue Management System with AI Agents

> **Document Status:** Demo MVP Baseline (locked from user's prompt + Q1 response: *busy government OPD + small private multi-specialty clinic, easy for everyday non-technical people*).

---

## 1. Judge's Review & Scope Decisions (Post-Q1 Critique)

| Concern | Decision Made for This Demo |
| --- | --- |
| **Dual setting tension** (government OPD vs. private multi-specialty clinic) | Support both via **two core intake paths**: (1) Walk-in assisted registration at the **Nurse Desk** (high-volume govt OPD style), and (2) Self-registration & appointment booking on **Patient Mobile Web** (private clinic style). |
| **Everyday usability** ("normal people easy to use") | Large touch targets (`>=48px`), plain language, clear color-coded statuses, one-screen token/QR card, **EN / हिन्दी / తెలుగు** language switcher for patient views, and a calm high-contrast design. |
| **No Aadhaar requirement** | Patients register with Name + Email/Phone + Password only. Walk-ins need only Name + Department (+ optional age/phone). Public displays show **only token numbers**, never names. |
| **AI Honesty & Safety** | Queue AI calls real authenticated DB tools (optional LLM API + deterministic zero-hallucination fallback). Medicine AI runs strict upload validation + local OCR (`tesseract.js`) + verification against curated public drug references (optional openFDA lookup). Never diagnoses or recommends dosages. |
| **ML Wait-Time Realism** | Transparent baseline estimator blended with actual completed consultation durations. Returns a **time range** and **contributing factors** — never pretends to be a hospital-trained ML model without real data. |
| **Real Notifications Only** | In-app + live Socket.IO notifications backed by MongoDB. SMS/email providers are explicitly shown as *Not Configured* unless credentials are provided. |

---

## 2. MVP Features vs. Future Enhancements

### Included in MVP Demo
- Role-based JWT + bcrypt authentication (`patient`, `doctor`, `nurse`, `admin`) with strict server-side RBAC.
- Atomic daily department token generation (`GEN-001`, `PED-001`, etc.) with duplicate-active-token protection.
- QR code token card & privacy-first public waiting-room TV display (`/display`).
- Live queue updates & reconnect synchronization via Socket.IO.
- Controlled emergency priority workflow (anyone can request; **Doctor/Admin must approve**; audited).
- Nurse walk-in registration & check-in desk.
- Doctor queue calling (`Call Next`, `Start Consultation`, `Complete`, `Skip`, availability toggle).
- Admin dashboard (departments, staff accounts, doctor schedules, analytics charts, audit logs, notification status).
- Queue AI Assistant connected to authenticated backend tools.
- Medicine AI Assistant (name/label/package image OCR + strict reference verification + safety guardrails).
- Transparent wait-time estimator with range and factors.
- EN / HI / TE patient UI language switcher.
- Automated Vitest + Supertest integration, RBAC, concurrency, and AI safety tests.

### Future Enhancements (Post-Hackathon)
- Real SMS/WhatsApp/IVR gateway integration (Twilio / MSG91 / NIC) for feature-phone patients.
- Multi-branch hospital federation and ABDM (Ayushman Bharat Digital Mission) FHIR interoperability (with formal legal/compliance review).
- ML wait-time prediction trained on anonymized multi-month real OPD logs.
- Thermal ticket printer integration (ESC/POS) at nurse desks.
- Accessibility screen-reader voice announcements in regional languages for lobby displays.
- Formal third-party penetration testing & DPDP Act compliance audit.

---

## 3. System Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite + Tailwind (SPA)"]
    Pub["Public / Lobby TV (/display)"]
    Pat["Patient Portal (EN/HI/TE)"]
    Doc["Doctor Dashboard"]
    Nur["Nurse Desk"]
    Adm["Admin Console"]
  end

  subgraph Server["Node.js + Express + Socket.IO"]
    API["REST API + Zod Validation + Rate Limit"]
    Auth["JWT + bcrypt + RBAC Middleware"]
    QueueSvc["Atomic Token & Wait-Time Service"]
    SockSvc["Socket.IO Room Broadcaster"]
    QAI["Queue AI Tool Engine (+ Optional LLM)"]
    MAI["Medicine AI (OCR + Verified Ref + openFDA)"]
    Audit["Audit Logger"]
  end

  subgraph DB["MongoDB"]
    Users[(Users)]
    Depts[(Departments)]
    Counters[(Counters)]
    Tokens[(QueueTokens)]
    Appts[(Appointments)]
    Emerg[(EmergencyRequests)]
    Notif[(Notifications)]
    Meds[(MedicineReferences)]
    Logs[(AuditLogs)]
  end

  Pub --> API
  Pat --> API
  Doc --> API
  Nur --> API
  Adm --> API
  Client <-->|"WebSocket + Reconnect Sync"| SockSvc

  API --> Auth
  Auth --> QueueSvc
  Auth --> QAI
  Auth --> MAI
  QueueSvc --> DB
  QueueSvc --> SockSvc
  QueueSvc --> Audit
  QAI --> Tokens
  QAI --> Depts
  MAI --> Meds
  Audit --> Logs
```

---

## 4. Database ER Diagram

```mermaid
erDiagram
  USERS ||--o{ QUEUETOKENS : "owns (patient)"
  USERS ||--o{ APPOINTMENTS : "books"
  DEPARTMENTS ||--o{ USERS : "assigns (doctor/nurse)"
  DEPARTMENTS ||--o{ QUEUETOKENS : "contains"
  DEPARTMENTS ||--o{ COUNTERS : "sequences daily"
  DEPARTMENTS ||--o{ APPOINTMENTS : "schedules"
  QUEUETOKENS ||--o{ EMERGENCYREQUESTS : "priority request"
  USERS ||--o{ NOTIFICATIONS : "receives"
  USERS ||--o{ AUDITLOGS : "actor"
```

### Key Indexes & Data Minimization
- `Counters`: unique `{ departmentId, dateKey }` — atomic `$inc` prevents duplicate tokens under concurrency.
- `QueueTokens`: unique `{ departmentId, dateKey, sequenceNumber }`; partial unique index on `{ patientId, departmentId, dateKey }` where status is active (`Waiting`, `Checked In`, `Called`, `In Consultation`) to block duplicate active tokens for registered patients.
- `Users`: unique `{ email }`, password stored only as bcrypt hash (`select: false`).
- `MedicineSearchHistory`: **NOT persisted** by default to protect patient privacy.
- `AuditLogs`: append-only operational event log with actor role, action, target ID, metadata (no raw passwords or medical images), and timestamp.

---

## 5. REST API Summary

| Area | Endpoint | Access |
| --- | --- | --- |
| Health | `GET /api/health` | Public |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile` | Public / Auth |
| Departments | `GET /api/departments`, `GET /api/departments/:id/doctors` | Public |
| Public Queue | `GET /api/queue/public` (token numbers only, zero PII) | Public |
| Patient Queue | `GET /api/queue/my-tokens`, `GET /api/queue/tokens/:id`, `POST /api/queue/tokens`, `POST /api/queue/tokens/:id/cancel` | Patient |
| Staff Queue | `GET /api/queue/department/:deptId`, `POST /api/queue/walk-in`, `POST /api/queue/tokens/:id/check-in`, `POST /api/queue/department/:deptId/call-next`, `POST /api/queue/tokens/:id/status`, `PUT /api/queue/doctor/availability` | Nurse / Doctor / Admin |
| Appointments | `GET /api/appointments/my`, `POST /api/appointments`, `POST /api/appointments/:id/cancel` | Patient / Staff |
| Emergency | `POST /api/emergency`, `GET /api/emergency`, `POST /api/emergency/:id/review` | Patient/Staff raise; Doctor/Admin review |
| Notifications | `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all` | Auth (own only) |
| Queue AI | `POST /api/ai/queue/chat` | Patient / Auth |
| Medicine AI | `POST /api/ai/medicine/analyze` (JSON or multipart image) | Auth |
| Admin | `GET /api/admin/overview`, `GET/POST/PUT /api/admin/departments`, `GET/POST/PUT /api/admin/users`, `GET /api/admin/audit-logs`, `GET /api/admin/settings` | Admin |

---

## 6. Security & Privacy Controls
- Passwords hashed with `bcryptjs` (salt rounds: 10).
- JWT with configurable secret & expiry; `Authorization: Bearer` header.
- Role-based authorization middleware on every protected endpoint.
- Zod schema validation on request bodies.
- Rate limiting on auth, AI, and general API routes.
- Helmet security headers + strict CORS origin configuration.
- File upload hardening: `multer.memoryStorage()`, 5 MB max, strict MIME + magic-byte signature validation (`JPEG`/`PNG`/`WEBP`), never stored on disk.
- Zero PII exposed on public display routes or cross-user endpoints.
- Honest error messages without leaking stack traces in production.

---

## 7. Risk Analysis & Mitigations
| Risk | Mitigation |
| --- | --- |
| Duplicate tokens during rush hour | MongoDB atomic `$inc` counter per `{ dept, dateKey }` + unique DB index |
| Patient views another patient's token/AI data | Strict ownership checks (`token.patientId === req.user._id`) on server |
| Medicine OCR misreads label | Requires user confirmation; strict DB verification; displays uncertainty & safety disclaimer |
| Client disconnects during live queue | Socket.IO auto-reconnect + automatic full state re-fetch on reconnect |
| Real emergency delayed by digital queue | Persistent emergency guidance banner (`Call 108 / Go to ER Desk`) + Doctor-only override |
| MongoDB temporarily unavailable | Health check reports `503` degraded state; API returns clean `503` errors without crashing |
