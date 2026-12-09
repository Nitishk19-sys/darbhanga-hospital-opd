-- ============================================================================
-- Darbhanga Multi-Speciality Hospital - Smart OPD Queue & Paperless EMR System
-- Migration 0002: Enterprise Row-Level Security (RLS) & Realtime Publication
-- ============================================================================

-- Helper functions for RBAC policy checks
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = (select auth.uid()) AND active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_department_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT department_id FROM public.profiles WHERE id = (select auth.uid()) AND active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_room_no()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT room_no FROM public.profiles WHERE id = (select auth.uid()) AND active = true LIMIT 1;
$$;

-- Restrict helper & token RPC functions from anonymous/public execution on PostgREST
DO $$
BEGIN
  REVOKE ALL ON FUNCTION public.assign_next_token(uuid, date) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.assign_next_token(uuid, date) TO service_role;
  REVOKE ALL ON FUNCTION public.calculate_rolling_avg_consult_minutes(uuid, integer) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.calculate_rolling_avg_consult_minutes(uuid, integer) TO authenticated, service_role;
  REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, service_role;
  REVOKE ALL ON FUNCTION public.current_user_department_id() FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.current_user_department_id() TO authenticated, service_role;
  REVOKE ALL ON FUNCTION public.current_user_room_no() FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.current_user_room_no() TO authenticated, service_role;
EXCEPTION WHEN undefined_object THEN
  NULL;
END
$$;

-- ----------------------------------------------------------------------------
-- Enable Row Level Security on ALL sensitive tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_queue_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. departments: Public read for active OPD listing; Admin write
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "departments_public_read" ON public.departments;
CREATE POLICY "departments_public_read"
  ON public.departments FOR SELECT
  USING (active = true OR public.current_user_role() = 'ADMIN');

DROP POLICY IF EXISTS "departments_admin_all" ON public.departments;
CREATE POLICY "departments_admin_all"
  ON public.departments FOR ALL
  USING (public.current_user_role() = 'ADMIN')
  WITH CHECK (public.current_user_role() = 'ADMIN');

-- ----------------------------------------------------------------------------
-- 2. profiles: Public doctor directory read (doctors only); Staff self-read; Admin all
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_doctor_directory_read" ON public.profiles;
CREATE POLICY "profiles_doctor_directory_read"
  ON public.profiles FOR SELECT
  USING (
    (role = 'DOCTOR' AND active = true)
    OR id = (select auth.uid())
    OR public.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
  );

DROP POLICY IF EXISTS "profiles_admin_manage" ON public.profiles;
CREATE POLICY "profiles_admin_manage"
  ON public.profiles FOR ALL
  USING (public.current_user_role() = 'ADMIN')
  WITH CHECK (public.current_user_role() = 'ADMIN');

-- ----------------------------------------------------------------------------
-- 3. family_accounts: Admin, Receptionist, Nurse, Doctor (restricted)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "family_accounts_staff_select" ON public.family_accounts;
CREATE POLICY "family_accounts_staff_select"
  ON public.family_accounts FOR SELECT
  USING (public.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE', 'DOCTOR'));

DROP POLICY IF EXISTS "family_accounts_desk_insert_update" ON public.family_accounts;
CREATE POLICY "family_accounts_desk_insert_update"
  ON public.family_accounts FOR INSERT
  WITH CHECK (public.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

DROP POLICY IF EXISTS "family_accounts_desk_update" ON public.family_accounts;
CREATE POLICY "family_accounts_desk_update"
  ON public.family_accounts FOR UPDATE
  USING (public.current_user_role() IN ('ADMIN', 'RECEPTIONIST'))
  WITH CHECK (public.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

-- ----------------------------------------------------------------------------
-- 4. patients: Staff can read; Doctors only patients in their department/appointments
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "patients_staff_select" ON public.patients;
CREATE POLICY "patients_staff_select"
  ON public.patients FOR SELECT
  USING (
    public.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
    OR (
      public.current_user_role() = 'DOCTOR'
      AND EXISTS (
        SELECT 1 FROM public.appointments a
         WHERE a.patient_id = patients.id
           AND (a.doctor_id = (select auth.uid()) OR a.department_id = public.current_user_department_id())
      )
    )
  );

DROP POLICY IF EXISTS "patients_desk_insert" ON public.patients;
CREATE POLICY "patients_desk_insert"
  ON public.patients FOR INSERT
  WITH CHECK (public.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

DROP POLICY IF EXISTS "patients_desk_update" ON public.patients;
CREATE POLICY "patients_desk_update"
  ON public.patients FOR UPDATE
  USING (public.current_user_role() IN ('ADMIN', 'RECEPTIONIST'))
  WITH CHECK (public.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

-- ----------------------------------------------------------------------------
-- 5. appointments: Strict role & department isolation
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "appointments_staff_select" ON public.appointments;
CREATE POLICY "appointments_staff_select"
  ON public.appointments FOR SELECT
  USING (
    public.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
    OR (
      public.current_user_role() = 'DOCTOR'
      AND (
        doctor_id = (select auth.uid())
        OR department_id = public.current_user_department_id()
        OR room_no = public.current_user_room_no()
      )
    )
  );

DROP POLICY IF EXISTS "appointments_desk_insert" ON public.appointments;
CREATE POLICY "appointments_desk_insert"
  ON public.appointments FOR INSERT
  WITH CHECK (public.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

DROP POLICY IF EXISTS "appointments_role_update" ON public.appointments;
CREATE POLICY "appointments_role_update"
  ON public.appointments FOR UPDATE
  USING (
    public.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
    OR (
      public.current_user_role() = 'DOCTOR'
      AND (doctor_id = (select auth.uid()) OR room_no = public.current_user_room_no())
    )
  )
  WITH CHECK (
    public.current_user_role() IN ('ADMIN', 'RECEPTIONIST', 'NURSE')
    OR (
      public.current_user_role() = 'DOCTOR'
      AND (doctor_id = (select auth.uid()) OR room_no = public.current_user_room_no())
    )
  );

-- ----------------------------------------------------------------------------
-- 6. vitals: Nurses and Reception/Admin/Assigned Doctors can view; ONLY Nurses/Admin write
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "vitals_select" ON public.vitals;
CREATE POLICY "vitals_select"
  ON public.vitals FOR SELECT
  USING (
    public.current_user_role() IN ('ADMIN', 'NURSE')
    OR (
      public.current_user_role() = 'DOCTOR'
      AND EXISTS (
        SELECT 1 FROM public.appointments a
         WHERE a.id = vitals.appointment_id
           AND (a.doctor_id = (select auth.uid()) OR a.department_id = public.current_user_department_id())
      )
    )
  );

DROP POLICY IF EXISTS "vitals_nurse_insert" ON public.vitals;
CREATE POLICY "vitals_nurse_insert"
  ON public.vitals FOR INSERT
  WITH CHECK (public.current_user_role() IN ('ADMIN', 'NURSE'));

DROP POLICY IF EXISTS "vitals_nurse_update" ON public.vitals;
CREATE POLICY "vitals_nurse_update"
  ON public.vitals FOR UPDATE
  USING (public.current_user_role() IN ('ADMIN', 'NURSE'))
  WITH CHECK (public.current_user_role() IN ('ADMIN', 'NURSE'));

-- ----------------------------------------------------------------------------
-- 7. medical_records: STRICT EMR ISOLATION!
--    Nurses CANNOT read or write prescriptions.
--    Receptionists CANNOT read or write prescriptions.
--    Doctors CANNOT view or write records outside their department/room.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "medical_records_doctor_dept_select" ON public.medical_records;
CREATE POLICY "medical_records_doctor_dept_select"
  ON public.medical_records FOR SELECT
  USING (
    public.current_user_role() = 'ADMIN'
    OR (
      public.current_user_role() = 'DOCTOR'
      AND (
        doctor_id = (select auth.uid())
        OR department_id = public.current_user_department_id()
      )
    )
  );

DROP POLICY IF EXISTS "medical_records_doctor_insert" ON public.medical_records;
CREATE POLICY "medical_records_doctor_insert"
  ON public.medical_records FOR INSERT
  WITH CHECK (
    public.current_user_role() = 'DOCTOR'
    AND doctor_id = (select auth.uid())
    AND (
      department_id = public.current_user_department_id()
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
    public.current_user_role() = 'DOCTOR'
    AND doctor_id = (select auth.uid())
  )
  WITH CHECK (
    public.current_user_role() = 'DOCTOR'
    AND doctor_id = (select auth.uid())
  );

-- ----------------------------------------------------------------------------
-- 8. room_queue_state: Public read (non-PHI queue display for TV/Trackers)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "room_queue_state_public_select" ON public.room_queue_state;
CREATE POLICY "room_queue_state_public_select"
  ON public.room_queue_state FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "room_queue_state_doctor_admin_write" ON public.room_queue_state;
CREATE POLICY "room_queue_state_doctor_admin_write"
  ON public.room_queue_state FOR ALL
  USING (
    public.current_user_role() = 'ADMIN'
    OR (public.current_user_role() = 'DOCTOR' AND doctor_id = (select auth.uid()))
  )
  WITH CHECK (
    public.current_user_role() = 'ADMIN'
    OR (public.current_user_role() = 'DOCTOR' AND doctor_id = (select auth.uid()))
  );

-- ----------------------------------------------------------------------------
-- 9. payment_transactions: Admin & Reception read; Server Service Role inserts/verifies
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "payment_transactions_admin_desk_select" ON public.payment_transactions;
CREATE POLICY "payment_transactions_admin_desk_select"
  ON public.payment_transactions FOR SELECT
  USING (public.current_user_role() IN ('ADMIN', 'RECEPTIONIST'));

-- ----------------------------------------------------------------------------
-- 10. Realtime Publication
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.appointments;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.room_queue_state;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END
$$;
