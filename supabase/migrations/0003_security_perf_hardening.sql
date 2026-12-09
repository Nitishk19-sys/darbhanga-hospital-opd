-- ============================================================================
-- Darbhanga Multi-Speciality Hospital - Smart OPD Queue & Paperless EMR System
-- Migration 0003: Security & Performance Hardening (Private RLS Schema + Indexes)
-- ============================================================================

-- 1. Move SECURITY DEFINER RLS helpers out of exposed `public` schema
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = (select auth.uid()) AND active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_user_department_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT department_id FROM public.profiles WHERE id = (select auth.uid()) AND active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_user_room_no()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT room_no FROM public.profiles WHERE id = (select auth.uid()) AND active = true LIMIT 1;
$$;

DO $$
BEGIN
  REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
  GRANT USAGE ON SCHEMA private TO authenticated, service_role;
  REVOKE ALL ON FUNCTION public.calculate_rolling_avg_consult_minutes(uuid, integer) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.calculate_rolling_avg_consult_minutes(uuid, integer) TO service_role;
EXCEPTION WHEN undefined_object THEN
  NULL;
END
$$;

-- 2. Update RLS policies to reference private.* and eliminate multiple permissive SELECT policies
DROP POLICY IF EXISTS "departments_public_read" ON public.departments;
DROP POLICY IF EXISTS "departments_admin_all" ON public.departments;
CREATE POLICY "departments_public_read"
  ON public.departments FOR SELECT
  USING (active = true OR private.current_user_role() = 'ADMIN');

CREATE POLICY "departments_admin_insert"
  ON public.departments FOR INSERT
  WITH CHECK (private.current_user_role() = 'ADMIN');

CREATE POLICY "departments_admin_update"
  ON public.departments FOR UPDATE
  USING (private.current_user_role() = 'ADMIN')
  WITH CHECK (private.current_user_role() = 'ADMIN');

CREATE POLICY "departments_admin_delete"
  ON public.departments FOR DELETE
  USING (private.current_user_role() = 'ADMIN');

DROP POLICY IF EXISTS "profiles_doctor_directory_read" ON public.profiles;
DROP POLICY IF EXISTS "profiles_admin_manage" ON public.profiles;
CREATE POLICY "profiles_doctor_directory_read"
  ON public.profiles FOR SELECT
  USING (
    (role = 'DOCTOR' AND active = true)
    OR id = (select auth.uid())
    OR private.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
  );

CREATE POLICY "profiles_admin_insert"
  ON public.profiles FOR INSERT
  WITH CHECK (private.current_user_role() = 'ADMIN');

CREATE POLICY "profiles_admin_update"
  ON public.profiles FOR UPDATE
  USING (private.current_user_role() = 'ADMIN')
  WITH CHECK (private.current_user_role() = 'ADMIN');

CREATE POLICY "profiles_admin_delete"
  ON public.profiles FOR DELETE
  USING (private.current_user_role() = 'ADMIN');

DROP POLICY IF EXISTS "family_accounts_staff_select" ON public.family_accounts;
CREATE POLICY "family_accounts_staff_select"
  ON public.family_accounts FOR SELECT
  USING (private.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE', 'DOCTOR'));

DROP POLICY IF EXISTS "family_accounts_desk_insert_update" ON public.family_accounts;
CREATE POLICY "family_accounts_desk_insert_update"
  ON public.family_accounts FOR INSERT
  WITH CHECK (private.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

DROP POLICY IF EXISTS "family_accounts_desk_update" ON public.family_accounts;
CREATE POLICY "family_accounts_desk_update"
  ON public.family_accounts FOR UPDATE
  USING (private.current_user_role() IN ('ADMIN', 'RECEPTIONIST'))
  WITH CHECK (private.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

DROP POLICY IF EXISTS "patients_staff_select" ON public.patients;
CREATE POLICY "patients_staff_select"
  ON public.patients FOR SELECT
  USING (
    private.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
    OR (
      private.current_user_role() = 'DOCTOR'
      AND EXISTS (
        SELECT 1 FROM public.appointments a
         WHERE a.patient_id = patients.id
           AND (a.doctor_id = (select auth.uid()) OR a.department_id = private.current_user_department_id())
      )
    )
  );

DROP POLICY IF EXISTS "patients_desk_insert" ON public.patients;
CREATE POLICY "patients_desk_insert"
  ON public.patients FOR INSERT
  WITH CHECK (private.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

DROP POLICY IF EXISTS "patients_desk_update" ON public.patients;
CREATE POLICY "patients_desk_update"
  ON public.patients FOR UPDATE
  USING (private.current_user_role() IN ('ADMIN', 'RECEPTIONIST'))
  WITH CHECK (private.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

DROP POLICY IF EXISTS "appointments_staff_select" ON public.appointments;
CREATE POLICY "appointments_staff_select"
  ON public.appointments FOR SELECT
  USING (
    private.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
    OR (
      private.current_user_role() = 'DOCTOR'
      AND (
        doctor_id = (select auth.uid())
        OR department_id = private.current_user_department_id()
        OR room_no = private.current_user_room_no()
      )
    )
  );

DROP POLICY IF EXISTS "appointments_desk_insert" ON public.appointments;
CREATE POLICY "appointments_desk_insert"
  ON public.appointments FOR INSERT
  WITH CHECK (private.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

DROP POLICY IF EXISTS "appointments_role_update" ON public.appointments;
CREATE POLICY "appointments_role_update"
  ON public.appointments FOR UPDATE
  USING (
    private.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
    OR (
      private.current_user_role() = 'DOCTOR'
      AND (doctor_id = (select auth.uid()) OR room_no = private.current_user_room_no())
    )
  )
  WITH CHECK (
    private.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
    OR (
      private.current_user_role() = 'DOCTOR'
      AND (doctor_id = (select auth.uid()) OR room_no = private.current_user_room_no())
    )
  );

DROP POLICY IF EXISTS "vitals_select" ON public.vitals;
CREATE POLICY "vitals_select"
  ON public.vitals FOR SELECT
  USING (
    private.current_user_role() IN ('ADMIN', 'NURSE')
    OR (
      private.current_user_role() = 'DOCTOR'
      AND EXISTS (
        SELECT 1 FROM public.appointments a
         WHERE a.id = vitals.appointment_id
           AND (a.doctor_id = (select auth.uid()) OR a.department_id = private.current_user_department_id())
      )
    )
  );

DROP POLICY IF EXISTS "vitals_nurse_insert" ON public.vitals;
CREATE POLICY "vitals_nurse_insert"
  ON public.vitals FOR INSERT
  WITH CHECK (private.current_user_role() IN ('ADMIN', 'NURSE'));

DROP POLICY IF EXISTS "vitals_nurse_update" ON public.vitals;
CREATE POLICY "vitals_nurse_update"
  ON public.vitals FOR UPDATE
  USING (private.current_user_role() IN ('ADMIN', 'NURSE'))
  WITH CHECK (private.current_user_role() IN ('ADMIN', 'NURSE'));

DROP POLICY IF EXISTS "medical_records_doctor_dept_select" ON public.medical_records;
CREATE POLICY "medical_records_doctor_dept_select"
  ON public.medical_records FOR SELECT
  USING (
    private.current_user_role() = 'ADMIN'
    OR (
      private.current_user_role() = 'DOCTOR'
      AND (
        doctor_id = (select auth.uid())
        OR department_id = private.current_user_department_id()
      )
    )
  );

DROP POLICY IF EXISTS "medical_records_doctor_insert" ON public.medical_records;
CREATE POLICY "medical_records_doctor_insert"
  ON public.medical_records FOR INSERT
  WITH CHECK (
    private.current_user_role() = 'DOCTOR'
    AND doctor_id = (select auth.uid())
    AND (
      department_id = private.current_user_department_id()
      OR EXISTS (
        SELECT 1 FROM public.appointments a
         WHERE a.id = medical_records.appointment_id
           AND a.doctor_id = (select auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "medical_records_doctor_update" ON public.medical_records;
CREATE POLICY "medical_records_doctor_update"
  ON public.medical_records FOR UPDATE
  USING (
    private.current_user_role() = 'DOCTOR'
    AND doctor_id = (select auth.uid())
  )
  WITH CHECK (
    private.current_user_role() = 'DOCTOR'
    AND doctor_id = (select auth.uid())
  );

DROP POLICY IF EXISTS "room_queue_state_public_select" ON public.room_queue_state;
DROP POLICY IF EXISTS "room_queue_state_doctor_admin_write" ON public.room_queue_state;
CREATE POLICY "room_queue_state_public_select"
  ON public.room_queue_state FOR SELECT
  USING (true);

CREATE POLICY "room_queue_state_doctor_admin_insert"
  ON public.room_queue_state FOR INSERT
  WITH CHECK (
    private.current_user_role() = 'ADMIN'
    OR (private.current_user_role() = 'DOCTOR' AND doctor_id = (select auth.uid()))
  );

CREATE POLICY "room_queue_state_doctor_admin_update"
  ON public.room_queue_state FOR UPDATE
  USING (
    private.current_user_role() = 'ADMIN'
    OR (private.current_user_role() = 'DOCTOR' AND doctor_id = (select auth.uid()))
  )
  WITH CHECK (
    private.current_user_role() = 'ADMIN'
    OR (private.current_user_role() = 'DOCTOR' AND doctor_id = (select auth.uid()))
  );

CREATE POLICY "room_queue_state_doctor_admin_delete"
  ON public.room_queue_state FOR DELETE
  USING (
    private.current_user_role() = 'ADMIN'
    OR (private.current_user_role() = 'DOCTOR' AND doctor_id = (select auth.uid()))
  );

DROP POLICY IF EXISTS "payment_transactions_admin_desk_select" ON public.payment_transactions;
CREATE POLICY "payment_transactions_admin_desk_select"
  ON public.payment_transactions FOR SELECT
  USING (private.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

-- Drop old exposed public helper functions
DROP FUNCTION IF EXISTS public.current_user_role();
DROP FUNCTION IF EXISTS public.current_user_department_id();
DROP FUNCTION IF EXISTS public.current_user_room_no();

-- 3. Covering indexes for all foreign keys
CREATE INDEX IF NOT EXISTS idx_appointments_created_by ON public.appointments (created_by);
CREATE INDEX IF NOT EXISTS idx_appointments_department_id ON public.appointments (department_id);
CREATE INDEX IF NOT EXISTS idx_appointments_parent_id ON public.appointments (parent_appointment_id);
CREATE INDEX IF NOT EXISTS idx_appointments_patient_id ON public.appointments (patient_id);
CREATE INDEX IF NOT EXISTS idx_medical_records_doctor_id ON public.medical_records (doctor_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_appointment_id ON public.payment_transactions (appointment_id);
CREATE INDEX IF NOT EXISTS idx_profiles_department_id ON public.profiles (department_id);
CREATE INDEX IF NOT EXISTS idx_room_queue_state_current_appt ON public.room_queue_state (current_appointment_id);
CREATE INDEX IF NOT EXISTS idx_room_queue_state_department_id ON public.room_queue_state (department_id);
CREATE INDEX IF NOT EXISTS idx_vitals_patient_id ON public.vitals (patient_id);
CREATE INDEX IF NOT EXISTS idx_vitals_recorded_by ON public.vitals (recorded_by);
