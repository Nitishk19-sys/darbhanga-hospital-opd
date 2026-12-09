export function isSupabaseBackendActive(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;
  if (mode === 'local') return false;
  return Boolean(
    url &&
      anon &&
      !url.includes('your-project-ref') &&
      !anon.includes('your-supabase-anon-key')
  );
}
