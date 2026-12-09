import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  response.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  return response;
}

function isSupabaseConfiguredInEdge(): boolean {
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

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Enforce HTTPS in production deployments behind proxy (Vercel / custom ingress)
  const proto = request.headers.get('x-forwarded-proto');
  const host = request.headers.get('host') || '';
  if (
    process.env.NODE_ENV === 'production' &&
    proto === 'http' &&
    !host.startsWith('localhost') &&
    !host.startsWith('127.0.0.1')
  ) {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = 'https:';
    return NextResponse.redirect(httpsUrl, 301);
  }

  let response = NextResponse.next({ request });

  const isProtectedPortalPage =
    pathname.startsWith('/portal') && !pathname.startsWith('/portal/login');

  if (isProtectedPortalPage) {
    if (isSupabaseConfiguredInEdge()) {
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
              cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
              response = NextResponse.next({ request });
              cookiesToSet.forEach(({ name, value, options }) =>
                response.cookies.set(name, value, options)
              );
            },
          },
        }
      );

      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        const loginUrl = new URL('/portal/login', request.url);
        loginUrl.searchParams.set('next', pathname);
        return applySecurityHeaders(NextResponse.redirect(loginUrl));
      }
    } else {
      const sessionCookie = request.cookies.get('dbh_staff_session')?.value;
      if (!sessionCookie || !sessionCookie.includes('.')) {
        const loginUrl = new URL('/portal/login', request.url);
        loginUrl.searchParams.set('next', pathname);
        return applySecurityHeaders(NextResponse.redirect(loginUrl));
      }
    }
  }

  return applySecurityHeaders(response);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
