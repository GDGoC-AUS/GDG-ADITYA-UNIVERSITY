'use client';

import { useEffect, useState } from 'react';
import { fetchAdmins, addAdmin, removeAdmin, getSessionToken, ApiAdmin } from '@/lib/api';
import { UserCheck, UserPlus, Trash2, Shield, ShieldAlert, Mail, Lock, ArrowLeft, RefreshCw } from 'lucide-react';
import Link from 'next/link';

export default function AdminManagementPage() {
  const [admins, setAdmins] = useState<ApiAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('user');
      if (stored) {
        const parsed = JSON.parse(stored);
        setCurrentUserRole(parsed.role || null);
      }
    } catch {
      // Ignore
    }
  }, []);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const token = getSessionToken();
      if (!token) {
        window.location.href = '/admin/login';
        return;
      }
      const list = await fetchAdmins(token);
      setAdmins(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load administrators');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  if (currentUserRole && currentUserRole !== 'ADMIN') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-red-500/20 bg-red-500/5 p-8 text-center">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-400 mb-4" />
          <h1 className="text-xl font-bold text-white mb-2">Administrator Access Required</h1>
          <p className="text-sm text-gray-400 mb-6">
            Only full system administrators have permission to manage administrator accounts.
          </p>
          <Link
            href="/admin/events"
            className="inline-block rounded-xl bg-gray-800 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700 transition"
          >
            ← Return to Event Management
          </Link>
        </div>
      </div>
    );
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password || !name.trim()) return;

    if (password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }

    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const token = getSessionToken();
      await addAdmin(
        { email: email.trim(), password, name: name.trim() },
        token
      );
      setSuccess(`Successfully provisioned administrator account for ${email.trim()}`);
      setEmail('');
      setName('');
      setPassword('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision administrator');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(id: string, adminEmail: string) {
    if (admins.length <= 1) {
      setError('Cannot revoke the final remaining administrator account');
      return;
    }

    if (!window.confirm(`Are you sure you want to revoke administrator privileges for ${adminEmail}?`)) {
      return;
    }

    setError('');
    setSuccess('');
    setRemovingId(id);
    try {
      const token = getSessionToken();
      await removeAdmin(id, token);
      setSuccess(`Revoked administrator privileges for ${adminEmail}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke administrator');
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
            <Shield className="h-8 w-8 text-red-400" />
            Administrator Management
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Provision and manage full administrator accounts for platform governance and team control.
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

      {/* Add Admin Form */}
      <div className="rounded-2xl border border-gray-800 bg-[#151b2e] p-6 shadow-xl">
        <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
          <UserPlus className="h-5 w-5 text-red-400" />
          Provision New Administrator
        </h2>
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-4">
            <label htmlFor="admin-name" className="block text-xs font-medium text-gray-300 mb-1.5">
              Full Name *
            </label>
            <input
              id="admin-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Lead Admin"
              className="h-11 w-full rounded-xl border border-gray-700 bg-[#0b1019] px-4 text-sm text-white placeholder:text-gray-500 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="admin-email" className="block text-xs font-medium text-gray-300 mb-1.5">
              Email Address *
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@gdgaditya.com"
                className="h-11 w-full rounded-xl border border-gray-700 bg-[#0b1019] pl-10 pr-4 text-sm text-white placeholder:text-gray-500 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
              />
            </div>
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="admin-password" className="block text-xs font-medium text-gray-300 mb-1.5">
              Secure Password *
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <input
                id="admin-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="h-11 w-full rounded-xl border border-gray-700 bg-[#0b1019] pl-10 pr-4 text-sm text-white placeholder:text-gray-500 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
              />
            </div>
          </div>
          <div className="sm:col-span-12 flex justify-end">
            <button
              type="submit"
              disabled={submitting || !email.trim() || !password || !name.trim()}
              className="h-11 rounded-xl bg-red-600 px-6 text-sm font-semibold text-white hover:bg-red-700 transition disabled:opacity-50"
            >
              {submitting ? 'Provisioning…' : 'Create Administrator'}
            </button>
          </div>
        </form>
      </div>

      {/* Admins List Table */}
      <div className="rounded-2xl border border-gray-800 bg-[#151b2e] overflow-hidden shadow-xl">
        <div className="p-6 border-b border-gray-800/80 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-red-400" />
            Active Administrators ({admins.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-400">Loading administrators…</div>
        ) : admins.length === 0 ? (
          <div className="p-8 text-center text-gray-400">No administrator records found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-800 bg-gray-950/40 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  <th className="p-4">Administrator</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Created</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60 text-sm">
                {admins.map((admin) => (
                  <tr key={admin.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="p-4">
                      <div className="font-semibold text-white">{admin.name}</div>
                      <div className="text-xs text-gray-400 font-mono mt-0.5">{admin.email}</div>
                    </td>
                    <td className="p-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500/20 text-red-300 border border-red-500/30">
                        <Shield className="h-3 w-3" />
                        {admin.role}
                      </span>
                    </td>
                    <td className="p-4">
                      {admin.emailVerified ? (
                        <span className="text-emerald-400 text-xs font-medium">✓ Active</span>
                      ) : (
                        <span className="text-gray-500 text-xs">Unverified</span>
                      )}
                    </td>
                    <td className="p-4 text-xs text-gray-400">
                      {new Date(admin.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => handleRemove(admin.id, admin.email)}
                        disabled={removingId === admin.id || admins.length <= 1}
                        title={admins.length <= 1 ? 'Cannot delete the only administrator' : 'Revoke Admin'}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20 transition disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {removingId === admin.id ? 'Revoking…' : 'Revoke Admin'}
                      </button>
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
