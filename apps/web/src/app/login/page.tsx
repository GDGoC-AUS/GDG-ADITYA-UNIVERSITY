'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/v1/auth/login`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Login failed');
      if (data.requiresOtp) {
        router.push(`/verify-otp?userId=${data.user.id}`);
        return;
      }
      localStorage.setItem('sessionToken', data.sessionToken);
      localStorage.setItem('user', JSON.stringify(data.user));
      router.push('/dashboard');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-intro">
        <p className="eyebrow">
          <span className="signal-dot" /> GDG on Campus · Aditya University
        </p>
        <h1>
          Make room
          <br />
          <em>for better questions.</em>
        </h1>
        <p>Sign in to keep track of your events, teams, registrations, and tickets.</p>
        <div className="auth-signal" aria-hidden="true">
          <span />
          <span />
          <span />
          <b>
            GDG<small>oc</small>
          </b>
        </div>
      </section>
      <section className="auth-form">
        <p className="eyebrow">Member access</p>
        <h2>Welcome back.</h2>
        <p className="auth-help">Use the email connected to your GDG account.</p>
        <form onSubmit={handleSubmit}>
          {error && (
            <div className="form-alert" role="alert">
              {error}
            </div>
          )}
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
          />
          <button className="button button--ink auth-submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">↗</span>
          </button>
        </form>
        <p className="auth-switch">
          Admin or organizer? <Link href="/admin/login">Use the admin portal</Link>
        </p>
      </section>
    </main>
  );
}
