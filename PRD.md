# Product Requirements Document (PRD)

**Project Name:** Smart OPD Queue & Paperless EMR System  
**Deployment Target:** Darbhanga Multi-Speciality Hospital (Darbhanga, Bihar, PIN: 846004)  
**Document Version:** 1.0.0  
**Status:** Approved for Autonomous Engineering  
**Primary Tech Stack:** Next.js 15 (App Router), TypeScript, Tailwind CSS, shadcn/ui, Supabase (PostgreSQL + Realtime), Razorpay (India), html5-qrcode, jsPDF, lucide-react

---

## 1. Executive Summary & Problem Statement

### 1.1 The Ground Reality
In tier-2/tier-3 healthcare facilities across Bihar (specifically Darbhanga), patients and attendants gather at hospital OPD counters as early as 6:00 AM solely to secure a paper slip (*purja*). This causes:
- 2 to 4 hours of physical waiting in crowded corridors.
- Overwhelmed registration counters handling cash and handwritten registers.
- Doctors managing stacks of paper files with unorganized patient complaints.
- Inability to track a patient's historical treatment records across family visits or episodic recurrences.

### 1.2 The Solution
A unified, real-time OPD Queue and Paperless Electronic Medical Record (EMR) ecosystem where:
- Online bookings and counter walk-ins feed into a single unified queue sequence.
- Patients arrive 30 minutes before their dynamic estimated time of arrival (ETA).
- Triage staff verify vitals prior to doctor entry via instant QR scans.
- Doctors operate from a tablet console with one-click queue controls, automated vitals ingestion, structured digital prescription generation, and instant historical illness search.

---

## 2. User Roles & Permission Matrix

| Role | Interface Endpoint | Primary Permissions |
|---|---|---|
| **Patient (Public)** | `/`, `/track/[ref_id]` | Book OPD slot, pay online, track real-time queue position, view digital purja. |
| **Receptionist / Desk** | `/portal/desk` | High-speed offline registration, collect cash/UPI, auto-print 80mm thermal purja with QR. |
| **Nurse / Triage Staff** | `/portal/triage` | Scan purja QR code, capture vitals (BP, Pulse, Temp, SPO2, Weight), mark patient `VITALS_DONE`. |
| **Doctor** | `/portal/doctor` | Call next token, view nurse-recorded vitals, write prescription (Rx), search patient history, mark `COMPLETED`. |
| **Lounge Display** | `/tv/[room_no]` | Public display view showing currently serving token and audio chime for token transitions. |
| **Hospital Superadmin** | `/portal/admin` | Manage doctors, shift slots, department pricing, financial collection audits, footfall analytics. |

---

## 3. Detailed Functional Modules & Technical Specifications

```
                              [ Unified Queue Ingestion ]
                               ┌─────────────┴────────────┐
                               ▼                          ▼
                       Online Web Booking        Reception Desk Walk-In
                               │                          │
                               └─────────────┬────────────┘
                                             ▼
                               [ Token Slip + QR Issued ]
                                             │
                                             ▼ (Arrival at Hospital)
                                   [ Triage / Nurse Desk ]
                                 (Scans QR -> Enters Vitals)
                                             │
                                             ▼
                                   [ Doctor Tablet Console ]
                             (Call Next -> View Vitals -> Write Rx)
                                             │
                               ┌─────────────┴────────────┐
                               ▼                          ▼
                     [ Realtime Queue TV ]     [ Permanent Cloud EMR ]
```

### Module 1: Patient Public Portal & Dynamic Tracker
- **Landing Page (`/`):**
  - Regional branding: Hospital name (*Darbhanga Multi-Speciality Hospital*), Darbhanga address (Laheriasarai / Tower Chowk area, Darbhanga, Bihar, PIN: 846004), helpline (+91 6272 245000), department listings (Cardiology, Orthopedics, Pediatrics, General Medicine, Gynaecology).
  - Doctor profiles with photos, qualifications, consultation charges, and active OPD timings.
  - Bilingual interface (Hindi / English toggle).
- **Appointment Booking Engine:**
  - Phone Number verification -> Fetch existing family members or register a new member with name, age, and gender.
  - Department and Doctor selection.
  - Chief complaints input with quick-select symptom chips (e.g., Bukhar / Fever, Pet Dard / Abdominal Pain, Khansi / Cough, Seene me Dard / Chest Pain).
  - Razorpay payment gateway integration (UPI, QR, RuPay, Netbanking).
  - DPDPA 2023 patient consent confirmation checkbox.
- **Digital Purja Generation:**
  - Standardized printable/downloadable format with unique `reference_no` (e.g., `DBH-2026-9041`), Token Number, Doctor Name, Room Number, and QR code.
- **Live Queue Tracker (`/track/[reference_no]`):**
  - Supabase Realtime subscription listening to appointment state changes.
  - Visual display: Current Serving Token vs User Token.
  - Calculated dynamic countdown timer.
  - Prominent prompt: "Please reach Triage Room 30 minutes before your scheduled ETA / कृपया अपने अनुमानित समय से 30 मिनट पहले ट्राइएज कक्ष में पहुँचें।"

### Module 2: Reception & Walk-In Cash Desk (`/portal/desk`)
- **Fast-Entry Form:** Optimized for sub-60-second keyboard-only data entry.
- **Previous Record Matcher:**
  - Input mobile number -> auto-populates known family members.
  - Option to link as follow-up to a previous visit using prior purja barcode/QR scan or illness tag selection.
- **Thermal Print Utility:**
  - CSS `@media print` optimized for 80mm and 58mm thermal receipt rolls.
  - High-contrast scannable QR code carrying appointment UUID and reference number.

### Module 3: Nurse Triage & Vitals Capture (`/portal/triage`)
- **Camera-Based QR Scanner:** Instant purja identification via `html5-qrcode`.
- **Rapid Vitals Modal:**
  - Blood Pressure (Systolic / Diastolic in mmHg)
  - Heart Rate / Pulse (bpm)
  - Body Temperature (°F)
  - Blood Oxygen Saturation (SPO2 %)
  - Body Weight (kg) & Height (cm)
- **Status Pipeline Progression:** Updating record status from `WAITING` -> `VITALS_DONE` immediately triggers a green status pill on the doctor's queue screen.

### Module 4: Doctor Tablet Console (`/portal/doctor`)
- **Split-Screen UX:**
  - **Left Sidebar:** Live token stream ordered by token number. Color tags indicate status (`Ready: Vitals Recorded`, `Waiting: Pre-triage`, `In Consultation`, `Skipped`).
  - **Main Viewport:** Current active patient record. Top vitals banner displays nurse-entered vitals.
- **Queue Control Deck:**
  - `[Call Next Patient]` -> Flags current patient as completed, broadcasts next token to TV and tracker.
  - `[Skip / Buffer]` -> Moves no-show patient to temporary buffer queue without deleting the token.
  - `[Hold / Lab Test]` -> Keeps patient on standby pending test reports.
  - `[Pause Queue (10 Min)]` -> Adds a temporary delay flag, adjusting all downstream patient ETAs.
- **Electronic Prescription (Rx) Engine:**
  - Autocomplete search for generic medications, forms (Tablet, Syrup, Injection), dosages, frequencies, and durations.
  - Lab test orders checklist (CBC, LFT, KFT, X-Ray, ECG, USG).
  - General clinical diagnosis notes.
- **Historical Record Search (Solves Episode Clutter):**
  - Global Search Bar indexed with PostgreSQL GIN full-text search.
  - Instant retrieval of past visits matching keywords (e.g., searching "fungal" or "pet dard" filters out unrelated visits).
  - 1-Click "Repeat Rx" button to copy past effective prescriptions into the current consultation.

### Module 5: Waiting Lounge TV Display (`/tv/[room_no]`)
- Full-screen dashboard designed for hospital display monitors.
- Displays: Room Number, Doctor Name, Currently Serving Token, Next 3 Upcoming Tokens.
- Audio alert: Browser Web Audio API chime plays whenever a new token is called.

### Module 6: Hospital Management & Analytics (`/portal/admin`)
- Daily OPD footfall, revenue audit by payment mode, doctor consultation duration metrics, department volume distributions.

---

## 4. Database Schema Specification (PostgreSQL / Supabase)

See schema in migrations and PRD requirements:
- `profiles`
- `family_accounts`
- `patients`
- `appointments`
- `vitals`
- `medical_records`
- Indexes on `appointments(doctor_id, appointment_date, token_number)`, `patients(full_name, uhid)`, `medical_records(patient_id, created_at DESC)`, and GIN FTS index on `medical_records`.
