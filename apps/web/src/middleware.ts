import { NextResponse, type NextRequest } from 'next/server';

import { createClient } from '@/utils/supabase/middleware';

export async function middleware(request: NextRequest) {
  const { supabase, supabaseResponse } = createClient(request);

  if (supabase) {
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser();

      const pathname = request.nextUrl.pathname;
      const isAdminRoute = pathname.startsWith('/admin');
      const isAdminLogin = pathname === '/admin/login';
      const isDashboard = pathname.startsWith('/dashboard');
      const isPublicAuth = pathname === '/login' || pathname === '/verify-otp';

      const sessionTokenCookie =
        request.cookies.get('sessionToken')?.value || request.cookies.get('token')?.value;
      const isAuthenticated = Boolean(user || sessionTokenCookie);

      // Protect admin routes (except login) and dashboard
      if ((isAdminRoute && !isAdminLogin) || isDashboard) {
        if (!isAuthenticated) {
          const redirectUrl = isAdminRoute ? '/admin/login' : '/login';
          return NextResponse.redirect(new URL(redirectUrl, request.url));
        }
      }

      // Prevent authenticated users from accessing login pages (optional, retain protection)
      if (isPublicAuth && isAuthenticated) {
        // Allow to stay, but could redirect to dashboard
      }
    } catch {
      // Supabase not configured or network unavailable — continue without auth refresh
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)']
};
