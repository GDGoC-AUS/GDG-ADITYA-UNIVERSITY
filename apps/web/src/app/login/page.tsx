import { redirect } from 'next/navigation';

/**
 * Public students do not need accounts to browse or register for free events.
 * Administrators and organizers sign in via /admin/login using HttpOnly cookies.
 */
export default function LoginPage() {
  redirect('/admin/login');
}
