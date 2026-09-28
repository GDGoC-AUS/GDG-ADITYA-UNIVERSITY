import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { apiUrl, safeParseJson } from '@/lib/api';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const origin = requestUrl.origin;

  if (code) {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      console.error('[OAuth Callback] exchangeCodeForSession failed:', error.message);
    } else if (data.session?.access_token) {
      try {
        const targetUrl = new URL(apiUrl('/api/auth/oauth'), origin).toString();
        const response = await fetch(targetUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken: data.session.access_token })
        });

        const appSession = await safeParseJson(response);

        if (response.ok && appSession?.sessionToken) {
          const redirectPath =
            appSession.user?.role === 'ADMIN' || appSession.user?.role === 'ORGANIZER'
              ? '/admin/events'
              : '/dashboard';
          const html = `<!DOCTYPE html>
<html>
  <head>
    <title>Authenticating...</title>
  </head>
  <body>
    <script>
      localStorage.setItem('sessionToken', ${JSON.stringify(appSession.sessionToken)});
      localStorage.setItem('user', JSON.stringify(${JSON.stringify(appSession.user)}));
      window.location.href = ${JSON.stringify(redirectPath)};
    </script>
  </body>
</html>`;
          return new NextResponse(html, {
            headers: {
              'Content-Type': 'text/html',
              'Set-Cookie': `sessionToken=${encodeURIComponent(appSession.sessionToken)}; Path=/; Max-Age=${60 * 60 * 24 * 30}; SameSite=Lax`
            }
          });
        } else {
          console.error(
            '[OAuth Callback] Backend /api/auth/oauth failed:',
            response.status,
            response.statusText,
            appSession
          );
        }
      } catch (err) {
        console.error('[OAuth Callback] Exception during backend OAuth exchange:', err);
      }
    } else {
      console.error('[OAuth Callback] No access token returned in session after code exchange');
    }
  } else {
    console.error('[OAuth Callback] No code search param provided in callback URL');
  }

  return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
}
