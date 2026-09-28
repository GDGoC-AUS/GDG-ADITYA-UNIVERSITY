import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiUrl, safeParseJson } from '@/lib/api';

export default async function HomePage() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get('sessionToken')?.value || cookieStore.get('token')?.value;

  if (!sessionToken) {
    redirect('/login');
  }

  try {
    const res = await fetch(apiUrl('/api/auth/me'), {
      headers: {
        Authorization: `Bearer ${sessionToken}`
      },
      cache: 'no-store'
    });

    if (!res.ok) {
      redirect('/login');
    }

    const user = await safeParseJson<{ role?: string }>(res);

    if (user?.role === 'ADMIN' || user?.role === 'ORGANIZER') {
      redirect('/admin/events');
    } else {
      redirect('/dashboard');
    }
  } catch {
    redirect('/login');
  }
}
