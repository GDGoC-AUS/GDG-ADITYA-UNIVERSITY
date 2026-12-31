'use client';

import { FormEvent, Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function VerifyOtpContent() {
  const router = useRouter();
  const params = useSearchParams();
  const userId = params.get('userId') || '';
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setStatus('');
    setLoading(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/v1/auth/verify-otp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, code })
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Verification failed');
      localStorage.setItem('sessionToken', data.sessionToken);
      localStorage.setItem('user', JSON.stringify(data.user));
      router.push('/dashboard');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  }
  function handleResendUnavailable() {
    setError('');
    setStatus(
      'Resending a code directly is not supported by the current backend. Please return to sign in to request a new verification code.'
    );
  }
  return (
    <main className="otp-page">
      <div className="otp-panel">
        <p className="eyebrow">
          <span className="signal-dot" /> Secure member access
        </p>
        <h1>
          One more
          <br />
          <em>small step.</em>
        </h1>
        <p>Enter the six-digit code sent to your email to continue to your dashboard.</p>
        <form onSubmit={submit}>
          {error && (
            <div className="form-alert" role="alert">
              {error}
            </div>
          )}
          {status && (
            <div className="form-status" role="status">
              {status}
            </div>
          )}
          <label htmlFor="code">Verification code</label>
          <input
            id="code"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            required
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
          />
          <button
            className="button button--ink auth-submit"
            disabled={loading || code.length !== 6}
          >
            {loading ? 'Checking…' : 'Verify code'} <span aria-hidden="true">↗</span>
          </button>
        </form>
        <button
          type="button"
          className="text-link otp-resend"
          onClick={handleResendUnavailable}
          disabled={loading}
        >
          Didn’t receive it? How to get a new code
        </button>
      </div>
    </main>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense
      fallback={
        <main className="otp-page">
          <div className="otp-panel">Loading verification…</div>
        </main>
      }
    >
      <VerifyOtpContent />
    </Suspense>
  );
}
