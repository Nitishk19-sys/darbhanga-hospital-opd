import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getPortalHomeForRole,
  isSupabaseBackendActive,
  signSessionToken,
  STAFF_COOKIE_NAME,
} from '@/lib/auth';
import { jsonErrorResponse } from '@/lib/db/errors';
import { getHospitalRepository } from '@/lib/db/hospital-service';

const loginSchema = z.object({
  email: z.string().email('Enter a valid staff email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.parse(body);

    const repo = getHospitalRepository();
    const { user } = await repo.authenticateStaff(parsed.email, parsed.password);

    const response = NextResponse.json({
      user,
      redirect_to: getPortalHomeForRole(user.role),
    });

    if (!isSupabaseBackendActive()) {
      const token = signSessionToken(user);
      const isHttps =
        request.headers.get('x-forwarded-proto') === 'https' ||
        request.url.startsWith('https://');
      response.cookies.set(STAFF_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttps,
        path: '/',
        maxAge: 12 * 60 * 60,
      });
    }

    return response;
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
