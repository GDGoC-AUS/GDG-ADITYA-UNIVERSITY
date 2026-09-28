'use client';

import { useEffect, useState } from 'react';
import { fetchOrganizers, addOrganizer, removeOrganizer, getSessionToken, ApiOrganizer } from '@/lib/api';
import { UserCheck, UserPlus, Trash2, Shield, ShieldCheck, Mail, ArrowLeft, RefreshCw } from 'lucide-react';
import Link from 'next/link';

export default function AdminOrganizersPage() {
  const [organizers, setOrganizers] = useState<ApiOrganizer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const token = getSessionToken();
      if (!token) {
        window.location.href = '/login';
        return;
      }
      const list = await fetchOrganizers(token);
      setOrganizers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organizers');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;

    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const token = getSessionToken();
      await addOrganizer({ email: email.trim(), name: name.trim() || undefined }, token);
      setSuccess(`Assigned ORGANIZER role to ${email.trim()}`);
      setEmail('');
      setName('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add organizer');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(id: string, email: string) {
    if (!window.confirm(`Are you sure you want to remove organizer privileges for ${email}?`)) {
      return;
    }

    setError('');
    setSuccess('');
    setRemovingId(id);
    try {
      const token = getSessionToken();
      await removeOrganizer(id, token);
      setSuccess(`Removed organizer privileges for ${email}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove organizer');
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-800 pb-6">
        <div>
          <Link
            href="/admin/events"
            className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Event Management
          </Link>
          <h1 className="text-3xl font-extrabold tracking-tight text-white flex items-center gap-3">
            <ShieldCheck className="h-8 w-8 text-blue-400" />
            Organizer & Staff Management
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Assign and manage ORGANIZER permissions for campus leads, event coordinators, and administrators.
          </p>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-700 bg-gray-800/80 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Alert Notices */}
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          {success}
        </div>
      )}

      {/* Add Organizer Form */}
      <div className="rounded-2xl border border-gray-800 bg-[#151b2e] p-6 shadow-xl">
        <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
          <UserPlus className="h-5 w-5 text-blue-400" />
          Assign New Organizer
        </h2>
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-6">
            <label htmlFor="organizer-email" className="block text-xs font-medium text-gray-300 mb-1.5">
              Email Address *
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <input
                id="organizer-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="lead@adityauniversity.in"
                className="h-11 w-full rounded-xl border border-gray-700 bg-[#0b1019] pl-10 pr-4 text-sm text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="organizer-name" className="block text-xs font-medium text-gray-300 mb-1.5">
              Full Name (Optional)
            </label>
            <input
              id="organizer-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. John Doe"
              className="h-11 w-full rounded-xl border border-gray-700 bg-[#0b1019] px-4 text-sm text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={submitting || !email.trim()}
              className="h-11 w-full rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:opacity-50"
            >
              {submitting ? 'Assigning...' : 'Assign Role'}
            </button>
          </div>
        </form>
      </div>

      {/* Organizers List Table */}
      <div className="rounded-2xl border border-gray-800 bg-[#151b2e] overflow-hidden shadow-xl">
        <div className="p-6 border-b border-gray-800/80 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-emerald-400" />
            Active Organizers & Administrators ({organizers.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-400">Loading authorized users…</div>
        ) : organizers.length === 0 ? (
          <div className="p-8 text-center text-gray-400">No organizers or admins found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-800 bg-gray-950/40 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  <th className="p-4">User</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Verified</th>
                  <th className="p-4">Joined</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60 text-sm">
                {organizers.map((user) => (
                  <tr key={user.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="p-4">
                      <div className="font-semibold text-white">{user.name}</div>
                      <div className="text-xs text-gray-400 font-mono mt-0.5">{user.email}</div>
                    </td>
                    <td className="p-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          user.role === 'ADMIN'
                            ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                            : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                        }`}
                      >
                        <Shield className="h-3 w-3" />
                        {user.role}
                      </span>
                    </td>
                    <td className="p-4">
                      {user.emailVerified ? (
                        <span className="text-emerald-400 text-xs font-medium">✓ Verified</span>
                      ) : (
                        <span className="text-gray-500 text-xs">Pending</span>
                      )}
                    </td>
                    <td className="p-4 text-xs text-gray-400">
                      {new Date(user.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-4 text-right">
                      {user.role === 'ORGANIZER' ? (
                        <button
                          onClick={() => handleRemove(user.id, user.email)}
                          disabled={removingId === user.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20 transition disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {removingId === user.id ? 'Revoking…' : 'Revoke Organizer'}
                        </button>
                      ) : (
                        <span className="text-xs text-gray-500 italic">Protected Admin</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
