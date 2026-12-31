'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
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
      router.push('/admin/events');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="auth-page admin-auth-page">
      <section className="auth-intro">
        <p className="eyebrow">
          <span className="signal-dot" /> Chapter operations
        </p>
        <h1>
          Keep the
          <br />
          <em>signal clear.</em>
        </h1>
        <p>
          The working space for organizers to publish events, manage participants, and keep the room
          moving.
        </p>
        <div className="admin-auth-rule" aria-hidden="true" />
      </section>
      <section className="auth-form">
        <p className="eyebrow">Organizer access</p>
        <h2>Admin portal.</h2>
        <p className="auth-help">Use your organizer credentials to continue.</p>
        <form onSubmit={submit}>
          {error && (
            <div className="form-alert" role="alert">
              {error}
            </div>
          )}
          <label htmlFor="admin-email">Email address</label>
          <input
            id="admin-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@example.com"
          />
          <label htmlFor="admin-password">Password</label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
          />
          <button className="button button--ink auth-submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Open workspace'} <span aria-hidden="true">↗</span>
          </button>
        </form>
        <p className="auth-switch">
          Participant? <Link href="/login">Use member sign in</Link>
        </p>
      </section>
    </main>
  );
}
