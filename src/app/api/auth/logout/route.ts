import { NextResponse } from 'next/server';
import { isSupabaseBackendActive, STAFF_COOKIE_NAME } from '@/lib/auth';
import { getSupabaseUserClient } from '@/lib/db/supabase-client';

export async function POST(request: Request) {
  if (isSupabaseBackendActive()) {
    try {
      const client = await getSupabaseUserClient();
      await client.auth.signOut();
    } catch {
      // Ignore signout errors
    }
  }

  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.url.startsWith('https://');
  const response = NextResponse.json({ ok: true });
  response.cookies.set(STAFF_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 0,
  });
  return response;
}
