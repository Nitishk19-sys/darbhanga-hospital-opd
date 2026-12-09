# TASKS.md — Smart OPD Queue & Paperless EMR System (GSD Master Plan)

**Hospital:** Darbhanga Multi-Speciality Hospital (Darbhanga, Bihar, PIN: 846004)  
**Architecture:** Next.js 15 (App Router) + TypeScript + Tailwind CSS + shadcn/ui + Supabase (PostgreSQL + RLS + Realtime) + Razorpay + html5-qrcode + jsPDF  
**Methodology:** GSD (Milestone Decomposition) → Ralph/Roophl Continuous Verification Loop → Security & Quality Audit

---

## Milestone 1: Project Scaffolding & Asset Ingestion
- [x] Initialize Next.js 15 TypeScript project with App Router, Tailwind CSS, ESLint, and core dependencies (`@supabase/supabase-js`, `@supabase/ssr`, `lucide-react`, `razorpay`, `html5-qrcode`, `jspdf`, `qrcode`, `canvas-confetti`, `zod`, `clsx`, `tailwind-merge`, `class-variance-authority`).
- [x] Generate and store realistic medical assets in `/public/`:
  - [x] `/public/logo.png` — Hospital crest & emblem (512x512 PNG)
  - [x] `/public/hospital-banner.jpg` — Modern hospital facade / OPD reception banner (1600x900 16:9 JPEG)
  - [x] `/public/doctors/dr-verma.jpg` — Dr. Rajesh Kumar Verma (Cardiology, 600x800 3:4 JPEG)
  - [x] `/public/doctors/dr-sharma.jpg` — Dr. Priya Sharma (Gynaecology, 600x800 3:4 JPEG)
  - [x] `/public/doctors/dr-khan.jpg` — Dr. Tariq Ahmad Khan (Orthopedics, 600x800 3:4 JPEG)
  - [x] `/public/doctors/dr-mishra.jpg` — Dr. Anand Mohan Mishra (General Medicine & Pediatrics, 600x800 3:4 JPEG)
- [x] Configure `next.config.ts` with Next/Image WebP optimization and strict HTTP security headers.
- [x] Build shadcn/ui base primitives (`Button`, `Card`, `Badge`, `Input`, `Label`, `Textarea`, `Checkbox`).

## Milestone 2: Database Schema, Migrations, RLS & Seeding
- [x] Create `/supabase/migrations/0001_initial_schema.sql` (`pgcrypto`, `uuid-ossp`, `departments`, `profiles`, `family_accounts`, `patients` with ABHA ID, `appointments`, `vitals`, `medical_records` with `tsvector` GIN FTS, `room_queue_state`, `payment_transactions`, atomic `assign_next_token`, `calculate_rolling_avg_consult_minutes`).
- [x] Create `/supabase/migrations/0002_rls_and_realtime.sql` (RLS enabled on all tables, Nurse Rx restriction, Doctor department/room isolation, `supabase_realtime` publication).
- [x] Create `/scripts/seed.ts` (`npm run seed`) seeding departments, staff, family accounts, patients, active queue, vitals, and historical EMR records.

## Milestone 3: Security Layer, Auth, Bilingual i18n & Data Access Engine
- [x] Build bilingual localization dictionary (`src/lib/i18n.ts` + `LanguageProvider`) covering Hindi & English.
- [x] Build centralized Darbhanga hospital constants (`src/lib/hospital-config.ts`) including Darbhanga, Bihar PIN `846004` details.
- [x] Implement dual-compatible backend persistence (`src/lib/db/supabase-service.ts` + `src/lib/db/local-service.ts` with PGlite).
- [x] Implement `src/middleware.ts` enforcing production HTTPS redirect, security headers, and `/portal/*` route protection.
- [x] Implement `/portal/login` and `/api/auth/*` with RBAC enforcement.
- [x] Implement Dynamic Rolling Average ETA Engine (`src/lib/queue-engine.ts`).
- [x] Implement Razorpay integration (`/api/payments/create-order`, `/api/payments/verify`) with server-side HMAC-SHA256 verification and idempotent token issuance.

## Milestone 4: Public Patient Zone (`/(public)`)
- [x] `/` — Hospital Landing Page + Multi-Step OPD Purja Booking Engine + `jsPDF` Digital Purja download.
- [x] `/track/[reference_no]` — Real-time Live Queue Tracker with bilingual labels, dynamic countdown, 30-min triage prompt, and automatic reconnect.
- [x] `/tv/[room_no]` — Waiting Lounge Public Display with Web Audio API chime alert on token transition.

## Milestone 5: Protected Staff Portals (`/(portal)`)
- [x] `/portal/desk` — Reception & Walk-In Cash Desk with sub-60s entry, family/follow-up matching, and 80mm thermal `@media print` receipt.
- [x] `/portal/triage` — Nurse Triage & Vitals Desk with `html5-qrcode` camera scanner + manual lookup transitioning status to `VITALS_DONE`.
- [x] `/portal/doctor` — Doctor Tablet Console with split-screen layout, optimistic queue deck (`Call Next`, `Hold`, `Skip`, `Pause`), vitals banner, structured Rx builder, GIN full-text history search, and 1-click `Repeat Rx`.
- [x] `/portal/admin` — Hospital Management & Analytics with daily footfall, payment mode audit, and doctor performance/shift management.

## Milestone 6: Deployment Configs & Documentation
- [x] Create `vercel.json` pinned to Mumbai (`bom1`) region with security headers.
- [x] Create `.env.production.example` with Supabase, Razorpay, and Auth variables.
- [x] Create `/docs/MAINTENANCE.md` with daily backup and disaster recovery procedures.
- [x] Create `README.md` with quickstart and demo credentials.

## Milestone 7: Automated Test Suite & End-to-End Verification
- [x] Unit & Integration Tests (`npm test`): ETA engine, Razorpay HMAC-SHA256 verification, full workflow DB integration, RBAC & PostgreSQL RLS SQL verification.
- [x] Browser E2E Verification (`npm run test:e2e`): HTTP 200 assets + WebP optimization, 375px mobile & 1024px tablet landscape responsiveness, online booking, walk-in consecutive token + 80mm thermal sheet, triage `VITALS_DONE`, Realtime `Call Next` push to `/tv/101` & `/track`, Digital Rx + FTS search (`Allergy`, `Pet dard`), and Admin portal.

## Milestone 8: Build, Lint, Ralph Loop & Security Audit
- [x] Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` with 0 errors.
- [x] Perform static security & TypeScript anti-pattern audit (CodeRabbit CLI not installed on Windows PATH; manual static security & RLS verification passed with 0 issues).
- [x] Re-seed clean state and start live production server (`http://localhost:3000`) for immediate verification.
