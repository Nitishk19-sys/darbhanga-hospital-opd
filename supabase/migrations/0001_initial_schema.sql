-- ============================================================================
-- Darbhanga Multi-Speciality Hospital - Smart OPD Queue & Paperless EMR System
-- Migration 0001: Extensions, Schema, Indexes, Triggers & Queue RPC Functions
-- ============================================================================

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS "pgcrypto";
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Skipping pgcrypto extension: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Skipping uuid-ossp extension: %', SQLERRM;
END $$;

-- ----------------------------------------------------------------------------
-- 1. Core Hospital Departments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name_en text NOT NULL,
  name_hi text NOT NULL,
  description_en text,
  description_hi text,
  base_fee integer NOT NULL DEFAULT 300 CHECK (base_fee >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. Staff Profiles (Admin, Doctor, Nurse, Receptionist)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY,
  email text UNIQUE NOT NULL,
  full_name text NOT NULL,
  full_name_hi text,
  role text NOT NULL CHECK (role IN ('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST')),
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  room_no text,
  qualification text,
  registration_no text,
  consultation_fee integer NOT NULL DEFAULT 400 CHECK (consultation_fee >= 0),
  opd_timings text DEFAULT '09:00 AM - 02:00 PM',
  avatar_url text,
  avg_consult_minutes numeric(5,2) NOT NULL DEFAULT 8.0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. Family Accounts (Mobile Number Anchored)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.family_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text UNIQUE NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$'),
  primary_contact_name text,
  address text NOT NULL DEFAULT 'Darbhanga, Bihar - 846004',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. Patients (ABDM 14-digit ABHA Ready + UHID)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_account_id uuid NOT NULL REFERENCES public.family_accounts(id) ON DELETE CASCADE,
  uhid text UNIQUE NOT NULL,
  abha_id text CHECK (abha_id IS NULL OR abha_id ~ '^[0-9]{14}$'),
  full_name text NOT NULL,
  age integer NOT NULL CHECK (age >= 0 AND age <= 130),
  gender text NOT NULL CHECK (gender IN ('MALE', 'FEMALE', 'OTHER')),
  blood_group text,
  allergies text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. OPD Appointments & Unified Queue Tokens
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_no text UNIQUE NOT NULL,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  room_no text NOT NULL,
  appointment_date date NOT NULL DEFAULT CURRENT_DATE,
  token_number integer NOT NULL CHECK (token_number > 0),
  visit_type text NOT NULL CHECK (visit_type IN ('ONLINE', 'WALK_IN', 'FOLLOW_UP')),
  parent_appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  chief_complaint text NOT NULL,
  symptom_tags text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'WAITING' CHECK (
    status IN ('WAITING', 'VITALS_DONE', 'IN_CONSULT', 'HOLD', 'SKIPPED', 'COMPLETED', 'CANCELLED')
  ),
  fee_amount integer NOT NULL CHECK (fee_amount >= 0),
  payment_mode text NOT NULL CHECK (payment_mode IN ('RAZORPAY', 'CASH', 'UPI_COUNTER', 'CARD_COUNTER')),
  payment_status text NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING', 'PAID', 'REFUNDED', 'FAILED')),
  razorpay_order_id text UNIQUE,
  razorpay_payment_id text UNIQUE,
  razorpay_signature text,
  dpdpa_consent boolean NOT NULL DEFAULT false,
  dpdpa_consent_at timestamptz,
  eta_minutes integer NOT NULL DEFAULT 15,
  called_at timestamptz,
  consult_started_at timestamptz,
  completed_at timestamptz,
  consult_duration_seconds integer,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (doctor_id, appointment_date, token_number)
);

-- ----------------------------------------------------------------------------
-- 6. Nurse Triage Vitals
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vitals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid UNIQUE NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  bp_systolic integer CHECK (bp_systolic IS NULL OR bp_systolic BETWEEN 40 AND 300),
  bp_diastolic integer CHECK (bp_diastolic IS NULL OR bp_diastolic BETWEEN 20 AND 200),
  pulse_bpm integer CHECK (pulse_bpm IS NULL OR pulse_bpm BETWEEN 25 AND 250),
  temp_f numeric(4,1) CHECK (temp_f IS NULL OR temp_f BETWEEN 85.0 AND 115.0),
  spo2 integer CHECK (spo2 IS NULL OR spo2 BETWEEN 40 AND 100),
  weight_kg numeric(5,1) CHECK (weight_kg IS NULL OR weight_kg BETWEEN 0.5 AND 350.0),
  height_cm numeric(5,1) CHECK (height_cm IS NULL OR height_cm BETWEEN 30.0 AND 260.0),
  triage_notes text,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 7. Paperless EMR / Medical Records with Full-Text Search
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.medical_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid UNIQUE NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  diagnosis text NOT NULL,
  illness_tags text[] NOT NULL DEFAULT '{}',
  clinical_notes text,
  medications jsonb NOT NULL DEFAULT '[]'::jsonb,
  lab_tests text[] NOT NULL DEFAULT '{}',
  follow_up_date date,
  doctor_name_snapshot text NOT NULL,
  doctor_reg_snapshot text NOT NULL,
  hospital_address_snapshot text NOT NULL DEFAULT 'Darbhanga Multi-Speciality Hospital, Laheriasarai - Tower Chowk Road, Darbhanga, Bihar - 846004',
  search_text text NOT NULL DEFAULT '',
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector(
      'english',
      coalesce(diagnosis, '') || ' ' ||
      coalesce(clinical_notes, '') || ' ' ||
      coalesce(search_text, '')
    )
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 8. Room Queue Live State & Dynamic Rolling Average State
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_queue_state (
  room_no text PRIMARY KEY,
  doctor_id uuid UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  current_serving_token integer NOT NULL DEFAULT 0,
  current_appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  is_paused boolean NOT NULL DEFAULT false,
  pause_minutes integer NOT NULL DEFAULT 0,
  pause_until timestamptz,
  rolling_avg_minutes numeric(5,2) NOT NULL DEFAULT 8.0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 9. Idempotent Payment Audit Ledger (Razorpay)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text UNIQUE NOT NULL,
  razorpay_order_id text UNIQUE,
  razorpay_payment_id text UNIQUE,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL CHECK (status IN ('CREATED', 'VERIFIED', 'FAILED')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 10. Performance Indexes (PRD Section 4)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_appointments_queue_lookup
  ON public.appointments (doctor_id, appointment_date, token_number);

CREATE INDEX IF NOT EXISTS idx_appointments_room_date
  ON public.appointments (room_no, appointment_date, status, token_number);

CREATE INDEX IF NOT EXISTS idx_appointments_reference
  ON public.appointments (reference_no);

CREATE INDEX IF NOT EXISTS idx_patients_name_uhid
  ON public.patients (full_name, uhid);

CREATE INDEX IF NOT EXISTS idx_patients_family
  ON public.patients (family_account_id);

CREATE INDEX IF NOT EXISTS idx_medical_records_patient_history
  ON public.medical_records (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_medical_records_dept_doctor
  ON public.medical_records (department_id, doctor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_medical_records_fts
  ON public.medical_records USING GIN (search_vector);

-- ----------------------------------------------------------------------------
-- 11. Triggers for updated_at & Search Text Materialization
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_appointments_touch_updated_at ON public.appointments;
CREATE TRIGGER trg_appointments_touch_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_room_queue_state_touch_updated_at ON public.room_queue_state;
CREATE TRIGGER trg_room_queue_state_touch_updated_at
  BEFORE UPDATE ON public.room_queue_state
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.populate_medical_record_search_text()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  med_names text := '';
  complaint_text text := '';
BEGIN
  SELECT coalesce(string_agg(elem->>'name', ' '), '')
    INTO med_names
    FROM jsonb_array_elements(coalesce(NEW.medications, '[]'::jsonb)) AS elem;

  SELECT coalesce(a.chief_complaint, '') || ' ' || coalesce(array_to_string(a.symptom_tags, ' '), '')
    INTO complaint_text
    FROM public.appointments a
   WHERE a.id = NEW.appointment_id;

  NEW.search_text := trim(
    coalesce(array_to_string(NEW.illness_tags, ' '), '') || ' ' ||
    coalesce(array_to_string(NEW.lab_tests, ' '), '') || ' ' ||
    coalesce(med_names, '') || ' ' ||
    coalesce(complaint_text, '')
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_medical_records_search_text ON public.medical_records;
CREATE TRIGGER trg_medical_records_search_text
  BEFORE INSERT OR UPDATE ON public.medical_records
  FOR EACH ROW
  EXECUTE FUNCTION public.populate_medical_record_search_text();

-- ----------------------------------------------------------------------------
-- 12. Atomic Token Assignment & Rolling Average Consult Duration RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_next_token(
  p_doctor_id uuid,
  p_appointment_date date DEFAULT CURRENT_DATE
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next_token integer;
BEGIN
  -- Serialize token generation per doctor + date using transaction advisory lock
  PERFORM pg_advisory_xact_lock(hashtext(p_doctor_id::text || ':' || p_appointment_date::text));

  SELECT coalesce(max(token_number), 0) + 1
    INTO v_next_token
    FROM public.appointments
   WHERE doctor_id = p_doctor_id
     AND appointment_date = p_appointment_date;

  RETURN v_next_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.calculate_rolling_avg_consult_minutes(
  p_doctor_id uuid,
  p_window_size integer DEFAULT 5
)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH recent AS (
    SELECT consult_duration_seconds
      FROM public.appointments
     WHERE doctor_id = p_doctor_id
       AND status = 'COMPLETED'
       AND consult_duration_seconds IS NOT NULL
       AND consult_duration_seconds BETWEEN 60 AND 3600
     ORDER BY completed_at DESC NULLS LAST
     LIMIT GREATEST(3, LEAST(p_window_size, 10))
  ),
  fallback AS (
    SELECT avg_consult_minutes
      FROM public.profiles
     WHERE id = p_doctor_id
  )
  SELECT CASE
    WHEN (SELECT count(*) FROM recent) >= 1
      THEN ROUND(((SELECT avg(consult_duration_seconds) FROM recent) / 60.0)::numeric, 2)
    ELSE coalesce((SELECT avg_consult_minutes FROM fallback), 8.0)
  END;
$$;
