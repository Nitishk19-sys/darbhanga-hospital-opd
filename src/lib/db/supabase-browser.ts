import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

export function createSupabaseBrowserClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;
  if (
    mode === 'local' ||
    !url ||
    !anon ||
    url.includes('your-project-ref') ||
    anon.includes('your-supabase-anon-key')
  ) {
    return null;
  }
  return createBrowserClient(url, anon);
}
