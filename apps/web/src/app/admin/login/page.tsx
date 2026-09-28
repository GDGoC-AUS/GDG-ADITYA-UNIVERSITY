'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiUrl, safeParseJson, storeSessionToken } from '@/lib/api';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await safeParseJson(response);

      if (!response.ok) {
        const errorMessage = data?.message
          ? Array.isArray(data.message)
            ? data.message.join(', ')
            : data.message
          : `Login failed (${response.status} ${response.statusText})`;
        throw new Error(errorMessage);
      }

      if (!data) {
        throw new Error('Received non-JSON response from server');
      }

      if (data.user?.role === 'PARTICIPANT') {
        throw new Error(
          'Participant accounts cannot access the management portal. Please sign in at /login.'
        );
      }

      if (data.requiresOtp) {
        // Admin/Organizer - redirect to OTP verification
        router.push(`/verify-otp?userId=${data.user.id}`);
        return;
      }

      storeSessionToken(data.sessionToken);
      localStorage.setItem('user', JSON.stringify(data.user));
      router.push('/admin/events');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0b0f19] px-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-white">Admin Portal</h1>
          <p className="mt-2 text-gray-400">GDG on Campus - Aditya University</p>
          <p className="mt-4 text-sm text-[#ea4335]">Admin & Organizer access only</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
          {error && (
            <div className="bg-red-900/20 border border-red-800 text-red-200 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-300">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full px-3 py-2 bg-[#151b2e] border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#ea4335] focus:border-transparent"
                placeholder="admin@example.com"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-300">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 block w-full px-3 py-2 bg-[#151b2e] border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#ea4335] focus:border-transparent"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-[#ea4335] hover:bg-[#c5221f] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#ea4335] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>

          <div className="text-center text-sm text-gray-400">
            <span>Participant? </span>
            <a href="/login" className="text-[#4285f4] hover:underline">
              Login here
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
