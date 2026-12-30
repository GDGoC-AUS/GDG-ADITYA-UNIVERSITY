'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { ArrowLeft } from 'lucide-react';
import { GlassActionButton, GlassButton } from '@/components/liquid-glass';
import { GlassInput, GlassInputError } from '@/components/liquid-glass/glass-input';
import { toast } from '@/components/liquid-glass/glass-toast';
import { GdgLogo } from '@/components/public/GdgLogo';
import { ThemeToggle } from '@/components/shared/ThemeToggle';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/admin/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpStep, setOtpStep] = useState<{ userId: string } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inFlightLoginRef = useRef(false);
  const inFlightOtpRef = useRef(false);

  // Wake cold-starting backend container & warm DB pool while user types credentials (no retries, no auth)
  useEffect(() => {
    void fetch('/api/v1/health', { cache: 'no-store' }).catch(() => {});
  }, []);

  const performLogin = async () => {
    if (inFlightLoginRef.current) return;
    setError(null);
    if (!email.trim() || !password) {
      throw new Error('Enter both your email and password.');
    }

    inFlightLoginRef.current = true;
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        throw new Error(msg || 'Invalid email or password');
      }

      if (data.requiresOtp) {
        setOtpStep({ userId: data.user.id });
        toast.info('Verification required', {
          description: 'Enter the 6-digit code sent to your email.'
        });
        return;
      }

      // Session token is stored strictly in an HttpOnly cookie set by the backend.
      toast.success('Signed in');
      router.replace(nextPath.startsWith('/admin') ? nextPath : '/admin/dashboard');
    } finally {
      inFlightLoginRef.current = false;
    }
  };

  const performVerifyOtp = async () => {
    if (!otpStep || inFlightOtpRef.current) return;
    setError(null);
    inFlightOtpRef.current = true;
    try {
      const res = await fetch('/api/v1/auth/verify-otp', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: otpStep.userId, code: otpCode.trim() })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Invalid verification code');
      toast.success('Verified');
      router.replace('/admin/dashboard');
    } finally {
      inFlightOtpRef.current = false;
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <div className="max-w-[1440px] w-full mx-auto px-5 sm:px-8 pt-6 flex items-center justify-between">
        <GlassButton
          asChild
          size="md"
          material="tinted"
          pull={false}
          icon={<ArrowLeft />}
          iconPosition="start"
          className="bg-surface text-ink dark:bg-surface-elevated border border-line"
        >
          <Link href="/">Public Site</Link>
        </GlassButton>
        <ThemeToggle size="md" />
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px] rounded-3xl bg-surface border border-line shadow-[0_12px_36px_rgba(15,23,42,0.06)] dark:shadow-none p-7 sm:p-9 space-y-6">
          <div className="text-center space-y-2.5">
            <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-surface-muted border border-line mx-auto">
              <GdgLogo className="w-9 h-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">Admin Sign In</h1>
            <p className="text-xs text-muted">GDG on Campus — Aditya University</p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-[#FCE8E6] border border-[#f5c2c0] dark:bg-[#3a1818] dark:border-[#6e2a2a] px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
            >
              {error}
            </div>
          )}

          {!otpStep ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void performLogin().catch((err) => {
                  const msg = err instanceof Error ? err.message : 'Unable to sign in';
                  setError(msg);
                  toast.error('Sign in failed', { description: msg });
                });
              }}
              className="space-y-4"
            >
              <Field name="email" className="flex flex-col gap-1.5">
                <FieldLabel className="text-xs font-semibold text-ink">Email</FieldLabel>
                <GlassInput
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  size="md"
                  clearable={false}
                  material="tinted"
                  value={email}
                  onValueChange={setEmail}
                  placeholder="admin@adityauniversity.in"
                  className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
                />
                <GlassInputError match="valueMissing">Enter your email.</GlassInputError>
              </Field>

              <Field name="password" className="flex flex-col gap-1.5">
                <FieldLabel className="text-xs font-semibold text-ink">Password</FieldLabel>
                <GlassInput
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  size="md"
                  clearable={false}
                  material="tinted"
                  value={password}
                  onValueChange={setPassword}
                  placeholder="Enter password"
                  className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
                />
                <GlassInputError match="valueMissing">Enter your password.</GlassInputError>
              </Field>

              <div className="pt-3 flex items-center justify-end gap-3">
                <GlassActionButton
                  type="submit"
                  size="lg"
                  material="tinted"
                  className="bg-[#1a73e8] text-white shadow-[0_6px_18px_rgba(26,115,232,0.28)]"
                  pendingLabel="Signing In"
                  successLabel="Signed In"
                  errorLabel="Try Again"
                  onAction={performLogin}
                  onActionError={(err) => {
                    const msg = err instanceof Error ? err.message : 'Unable to sign in';
                    setError(msg);
                    toast.error('Sign in failed', { description: msg });
                  }}
                >
                  Sign In
                </GlassActionButton>
              </div>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void performVerifyOtp().catch((err) => {
                  const msg = err instanceof Error ? err.message : 'Verification failed';
                  setError(msg);
                });
              }}
              className="space-y-4"
            >
              <p className="text-sm text-muted">
                Enter the 6-digit verification code sent to your email.
              </p>
              <Field name="otp" className="flex flex-col gap-1.5">
                <FieldLabel className="text-xs font-semibold text-ink">
                  Verification Code
                </FieldLabel>
                <GlassInput
                  type="text"
                  required
                  maxLength={6}
                  size="lg"
                  clearable={false}
                  material="tinted"
                  value={otpCode}
                  onValueChange={setOtpCode}
                  placeholder="000000"
                  className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
                  inputClassName="text-center font-mono text-lg tracking-[0.3em]"
                />
              </Field>
              <div className="pt-2 flex items-center justify-between gap-3">
                <GlassButton
                  size="md"
                  material="tinted"
                  onClick={() => {
                    setOtpStep(null);
                    setOtpCode('');
                    setError(null);
                  }}
                  className="bg-surface-muted text-ink border border-line"
                >
                  Back
                </GlassButton>
                <GlassActionButton
                  type="submit"
                  size="lg"
                  material="tinted"
                  className="bg-[#1a73e8] text-white"
                  pendingLabel="Verifying"
                  successLabel="Verified"
                  errorLabel="Try Again"
                  onAction={performVerifyOtp}
                  onActionError={(err) => {
                    const msg = err instanceof Error ? err.message : 'Verification failed';
                    setError(msg);
                  }}
                >
                  Verify
                </GlassActionButton>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <LoginFormInner />
    </Suspense>
  );
}
