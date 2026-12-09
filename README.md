# Darbhanga Multi-Speciality Hospital — Smart OPD Queue & Paperless EMR System

Production-ready, bilingual (English / Hindi) Smart OPD Queue & Electronic Medical Records (EMR) platform built for **Darbhanga Multi-Speciality Hospital (Darbhanga, Bihar – PIN: 846004)**.

## Tech Stack
- **Frontend & SSR:** Next.js 15 (App Router), TypeScript, Tailwind CSS, shadcn/ui, Lucide React
- **Database & Realtime:** Supabase (PostgreSQL + `pgcrypto` + `uuid-ossp` + GIN FTS + Row-Level Security + Realtime `queue-updates`) with automatic embedded PostgreSQL (`PGlite`) fallback for zero-config local evaluation & CI
- **Payments:** Razorpay India SDK with server-side HMAC-SHA256 verification & idempotency
- **Clinical Utilities:** `html5-qrcode` camera QR scanner, `jspdf` Purja & Digital Rx PDF generator, `qrcode`, Web Audio API TV chime, 80mm `@media print` thermal slip

## Route Architecture
### Public Zone (`/(public)`)
- `/` — Hospital Landing Page, Doctor Directory & 3-Step Online OPD Purja Booking Wizard
- `/track/[reference_no]` — Real-time Patient Queue Tracker with Dynamic Rolling-Average ETA Countdown
- `/tv/[room_no]` — Waiting Lounge TV Display (`/tv/101` .. `/tv/104`) with Web Audio Chime Alert

### Protected Staff Zone (`/(portal)` via `/portal/login`)
- `/portal/desk` — Reception & Walk-In Cash Desk (Sub-60s Entry + 80mm Thermal Print)
- `/portal/triage` — Nurse Triage QR Scanner & Vitals Capture (`WAITING` -> `VITALS_DONE`)
- `/portal/doctor` — Doctor Tablet Console (Split-screen Queue Control, Vitals Banner, Rx Builder, GIN Full-Text Historical Illness Search + 1-Click Repeat Rx)
- `/portal/admin` — Hospital Operations, Footfall & Revenue Audit Dashboard

## Quickstart (Local & Production)
```bash
npm install
npm run seed
npm run dev
```

For production deployment on Vercel (`bom1` Mumbai) + Supabase (`ap-south-1`), copy `.env.production.example` to `.env.local` (or Vercel Project Environment Variables), push `/supabase/migrations/*.sql` to your Supabase database, and run `npm run seed`.

## Verification Commands
```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

## Demo Staff Credentials
| Role | Email | Password | Portal |
|---|---|---|---|
| Doctor (Cardiology, Rm 101) | `dr.verma@darbhangahospital.in` | `DoctorOpd@2026` | `/portal/doctor` |
| Doctor (Gynaecology, Rm 102) | `dr.sharma@darbhangahospital.in` | `DoctorOpd@2026` | `/portal/doctor` |
| Doctor (Orthopedics, Rm 103) | `dr.khan@darbhangahospital.in` | `DoctorOpd@2026` | `/portal/doctor` |
| Doctor (Gen Med/Peds, Rm 104) | `dr.mishra@darbhangahospital.in` | `DoctorOpd@2026` | `/portal/doctor` |
| Nurse (Triage Desk) | `nurse.anita@darbhangahospital.in` | `NurseTriage@2026` | `/portal/triage` |
| Receptionist (Cash Desk) | `desk@darbhangahospital.in` | `DeskOpd@2026` | `/portal/desk` |
| Hospital Admin | `admin@darbhangahospital.in` | `HospitalAdmin@2026` | `/portal/admin` |
