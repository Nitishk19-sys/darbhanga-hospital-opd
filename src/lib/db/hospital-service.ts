import { cookies } from 'next/headers';
import {
  getSupabaseCookieUser,
  isSupabaseBackendActive,
  STAFF_COOKIE_NAME,
  verifySessionToken,
} from '@/lib/auth';
import { localHospitalRepository } from '@/lib/db/local-service';
import type { HospitalRepository } from '@/lib/db/repository-types';
import { supabaseHospitalRepository } from '@/lib/db/supabase-service';
import type { AuthSessionUser } from '@/types/hospital';

export function getHospitalRepository(): HospitalRepository {
  return isSupabaseBackendActive() ? supabaseHospitalRepository : localHospitalRepository;
}

export async function getCurrentStaffSessionUser(): Promise<AuthSessionUser | null> {
  const repo = getHospitalRepository();

  if (isSupabaseBackendActive()) {
    const supaUser = await getSupabaseCookieUser();
    if (!supaUser) return null;
    return repo.getStaffProfileById(supaUser.id);
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(STAFF_COOKIE_NAME)?.value;
  const payload = verifySessionToken(rawToken);
  if (!payload) return null;

  return repo.getStaffProfileById(payload.sub);
}
