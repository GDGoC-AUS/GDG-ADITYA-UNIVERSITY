'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { InteractiveGdgLogo } from '@/components/interactive-gdg-logo';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || 'Login failed');
      }

      const data = await response.json();

      if (data.requiresOtp) {
        router.push(`/verify-otp?userId=${data.user.id}`);
        return;
      }

      localStorage.setItem('sessionToken', data.sessionToken);
      localStorage.setItem('user', JSON.stringify(data.user));
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-20 pb-6">
      <section className="relative overflow-hidden rounded-[32px] border border-white/[0.07] bg-[#090d16] px-5 py-8 shadow-2xl shadow-black/20 sm:px-8 sm:py-12 lg:px-14 lg:py-14">
        <div
          className="pointer-events-none absolute -left-32 top-0 h-80 w-80 rounded-full bg-[#4285f4]/[0.07] blur-3xl"
        />
        <div
          className="pointer-events-none absolute -right-40 bottom-0 h-96 w-96 rounded-full bg-[#34a853]/[0.045] blur-3xl"
        />

        <div className="relative grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div className="flex min-h-[500px] flex-col justify-center">
            <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-gray-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34a853]" />
              GDG on Campus · Aditya University
            </div>

            <h1 className="max-w-xl text-4xl font-semibold tracking-[-0.04em] text-white sm:text-5xl lg:text-6xl">
              Build, learn and
              <span className="block bg-gradient-to-r from-[#4285f4] via-white to-[#34a853] bg-clip-text text-transparent">
                ship together.
              </span>
            </h1>

            <p className="mt-6 max-w-lg text-base leading-7 text-gray-400 sm:text-lg">
              Your hub for developer events, hackathons, workshops and the people building
              the next thing at Aditya University.
            </p>

            <div className="mt-6 sm:mt-8">
              <InteractiveGdgLogo />
            </div>

            <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-500 sm:mt-4">
              <span className="rounded-full border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                Events
              </span>
              <span className="rounded-full border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                Hackathons
              </span>
              <span className="rounded-full border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                Community
              </span>
            </div>
          </div>

          <div className="mx-auto w-full max-w-md">
            <div className="rounded-[28px] border border-white/[0.08] bg-[#101621]/90 p-6 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-8">
              <div className="mb-8">
                <p className="text-sm font-medium text-[#8ab4f8]">Welcome back</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">
                  Sign in to GDG
                </h2>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Continue to your events, registrations and community dashboard.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/20 bg-red-500/[0.08] px-4 py-3 text-sm leading-5 text-red-200"
                  >
                    {error}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="email"
                    className="mb-2 block text-sm font-medium text-gray-300"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
                    />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-12 w-full rounded-xl border border-white/[0.09] bg-[#0b1019] pl-10 pr-4 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-[#4285f4]/60 focus:ring-4 focus:ring-[#4285f4]/10"
                      placeholder="you@example.com"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="mb-2 block text-sm font-medium text-gray-300"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <LockKeyhole
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
                    />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-12 w-full rounded-xl border border-white/[0.09] bg-[#0b1019] pl-10 pr-11 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-[#4285f4]/60 focus:ring-4 focus:ring-[#4285f4]/10"
                      placeholder="Enter your password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-gray-500 transition hover:bg-white/[0.05] hover:text-gray-300 focus:outline-none focus:ring-2 focus:ring-[#4285f4]/40"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-[#090d16] transition hover:bg-gray-200 focus:outline-none focus:ring-4 focus:ring-white/15 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? 'Signing in…' : 'Sign in'}
                  {!loading && (
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  )}
                </button>

                <div className="pt-2 text-center text-sm text-gray-500">
                  <span>Admin or Organizer? </span>
                  <Link
                    href="/admin/login"
                    className="font-medium text-[#8ab4f8] transition hover:text-white"
                  >
                    Login here
                  </Link>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
