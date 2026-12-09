import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { AuthSessionUser, UserRole } from '@/types/hospital';

export const STAFF_COOKIE_NAME = 'dbh_staff_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours shift token

export function isSupabaseBackendActive(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;

  if (mode === 'local') return false;
  return Boolean(
    url &&
      anon &&
      service &&
      !url.includes('your-project-ref') &&
      !anon.includes('your-supabase-anon-key')
  );
}

let cachedDevSecret: string | null = null;

export function getAuthSessionSecret(): string {
  if (process.env.AUTH_SESSION_SECRET && process.env.AUTH_SESSION_SECRET.length >= 16) {
    return process.env.AUTH_SESSION_SECRET;
  }
  if (process.env.NODE_ENV === 'production' && isSupabaseBackendActive()) {
    throw new Error('AUTH_SESSION_SECRET must be set in production');
  }
  if (cachedDevSecret) return cachedDevSecret;

  const dataDir = path.join(process.cwd(), '.data');
  const secretPath = path.join(dataDir, '.session-secret');
  try {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    if (fs.existsSync(secretPath)) {
      cachedDevSecret = fs.readFileSync(secretPath, 'utf8').trim();
      if (cachedDevSecret.length >= 32) return cachedDevSecret;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
    cachedDevSecret = generated;
    return generated;
  } catch {
    cachedDevSecret = crypto.randomBytes(32).toString('hex');
    return cachedDevSecret;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const expectedBuf = Buffer.from(keyHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

interface SessionPayload {
  sub: string;
  role: UserRole;
  email: string;
  exp: number;
}

export function signSessionToken(user: Pick<AuthSessionUser, 'id' | 'role' | 'email'>): string {
  const payload: SessionPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getAuthSessionSecret())
    .update(encoded)
    .digest('base64url');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const actualBuf = Buffer.from(sig, 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.sub || !parsed.role || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getSupabaseCookieUser(): Promise<{ id: string; email?: string } | null> {
  if (!isSupabaseBackendActive()) return null;
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from Server Component read-only context
          }
        },
      },
    }
  );
  const { data } = await supabase.auth.getUser();
  return data.user ? { id: data.user.id, email: data.user.email } : null;
}

export function getPortalHomeForRole(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return '/portal/admin';
    case 'DOCTOR':
      return '/portal/doctor';
    case 'NURSE':
      return '/portal/triage';
    case 'RECEPTIONIST':
      return '/portal/desk';
  }
}

export function isRouteAllowedForRole(pathname: string, role: UserRole): boolean {
  if (role === 'ADMIN') return true;
  if (pathname.startsWith('/portal/desk')) return role === 'RECEPTIONIST';
  if (pathname.startsWith('/portal/triage')) return role === 'NURSE';
  if (pathname.startsWith('/portal/doctor')) return role === 'DOCTOR';
  if (pathname.startsWith('/portal/admin')) return false;
  return true;
}
