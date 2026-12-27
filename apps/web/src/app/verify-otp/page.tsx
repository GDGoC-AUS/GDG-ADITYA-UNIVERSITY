import { redirect } from 'next/navigation';

/**
 * OTP verification is handled inline inside /admin/login with HttpOnly cookies.
 * Redirect legacy direct visits cleanly without storing tokens in localStorage.
 */
export default function VerifyOtpPage() {
  redirect('/admin/login');
}
