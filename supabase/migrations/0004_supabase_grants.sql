-- ============================================================================
-- Darbhanga Multi-Speciality Hospital - Smart OPD Queue & Paperless EMR System
-- Migration 0004: Explicit Least-Privilege Grants for Supabase Data API Roles
-- ============================================================================

DO $$
BEGIN
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

  -- Service Role: full server-side administrative access
  GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
  GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
  GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;

  -- Anonymous Role: strictly read-only on non-PHI public directory & queue state (enforced via RLS)
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
  GRANT SELECT ON public.departments TO anon;
  GRANT SELECT ON public.profiles TO anon;
  GRANT SELECT ON public.room_queue_state TO anon;

  -- Authenticated Staff Role: least-privilege table grants (row access strictly enforced via RLS)
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.departments TO authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.family_accounts TO authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.patients TO authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.appointments TO authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.vitals TO authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.medical_records TO authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.room_queue_state TO authenticated;
  GRANT SELECT ON public.payment_transactions TO authenticated;

  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
  GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, service_role;
  GRANT EXECUTE ON FUNCTION private.current_user_department_id() TO authenticated, service_role;
  GRANT EXECUTE ON FUNCTION private.current_user_room_no() TO authenticated, service_role;
EXCEPTION WHEN undefined_object THEN
  NULL;
END
$$;
