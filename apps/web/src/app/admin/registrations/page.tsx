'use client';

import React, { useEffect, useState } from 'react';
import { Check, Download, Search } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { toast } from '@/components/liquid-glass/glass-toast';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiRequest } from '@/lib/admin-api';

interface RegItem {
  id: string;
  registrationNumber: string | null;
  fullName: string;
  email: string;
  department: string | null;
  academicYear: string | null;
  status: string;
  checkedInAt: string | null;
  createdAt: string;
  event: { id: string; title: string } | null;
}

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'WAITLISTED', label: 'Waitlisted' },
  { value: 'CANCELLED', label: 'Cancelled' }
];

export default function AdminRegistrationsPage() {
  const [items, setItems] = useState<RegItem[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (q = search, s = status, requestedPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({ page: String(requestedPage) });
      if (q.trim()) sp.set('search', q.trim());
      if (s && s !== 'ALL') sp.set('status', s);
      const data = await apiRequest<{
        items: RegItem[];
        pagination: { page: number; pages: number };
      }>(`/registrations/admin${sp.toString() ? `?${sp.toString()}` : ''}`);
      setItems(data.items || []);
      setPage(data.pagination.page);
      setPages(data.pagination.pages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load registrations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load('', 'ALL');
  }, []);

  const toggleCheckIn = async (item: RegItem) => {
    try {
      await apiRequest(`/registrations/${item.id}/checkin`, {
        method: 'PATCH',
        body: JSON.stringify({ checkedIn: !item.checkedInAt })
      });
      toast.success(!item.checkedInAt ? 'Checked in' : 'Check-in undone', {
        description: item.fullName
      });
      await load();
    } catch (err) {
      toast.error('Check-in failed', {
        description: err instanceof Error ? err.message : 'Unable to update check-in'
      });
    }
  };

  return (
    <AdminShell
      title="Registrations"
      subtitle="Search attendees, manage check-in status, and export CSV"
      actions={
        <GlassButton
          asChild
          size="md"
          material="tinted"
          icon={<Download />}
          iconPosition="start"
          className="bg-surface text-ink dark:bg-surface-elevated border border-line"
        >
          <a href="/api/v1/registrations/admin/export">Export CSV</a>
        </GlassButton>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(search, status, 1);
        }}
        className="flex flex-col md:flex-row md:items-end gap-3 mb-5"
      >
        <div className="flex-1 w-full">
          <label htmlFor="reg-search" className="block text-xs font-semibold text-ink mb-1.5">
            Search
          </label>
          <GlassInput
            id="reg-search"
            type="search"
            size="lg"
            clearable={false}
            material="tinted"
            start={<Search />}
            value={search}
            onValueChange={setSearch}
            placeholder="Search name, email, department, or registration ID…"
            aria-label="Search registrations"
            className="w-full bg-surface text-ink dark:bg-surface-elevated border border-line"
          />
        </div>
        <GlassSelect
          label="Status"
          options={STATUS_OPTIONS}
          value={status}
          onValueChange={(next) => {
            const val = next || 'ALL';
            setStatus(val);
            void load(search, val, 1);
          }}
          className="w-full md:w-52 [&_label]:text-xs [&_label]:font-semibold [&_label]:text-ink"
        />
        <GlassButton type="submit" size="lg" material="tinted" className="bg-[#1a73e8] text-white">
          Filter
        </GlassButton>
      </form>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[#FCE8E6] border border-[#f5c2c0] dark:bg-[#3a1818] dark:border-[#6e2a2a] px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
        >
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-surface border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted text-xs text-muted uppercase">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">ID</th>
                <th className="px-4 py-3 text-left font-semibold">Attendee</th>
                <th className="px-4 py-3 text-left font-semibold">Event</th>
                <th className="px-4 py-3 text-left font-semibold">Dept / Year</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Check-in</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted">
                    Loading registrations…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted">
                    No registrations match your filter.
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono text-xs text-muted">
                      {r.registrationNumber || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{r.fullName}</p>
                      <p className="text-xs text-muted">{r.email}</p>
                    </td>
                    <td className="px-4 py-3 text-ink/90">{r.event?.title || '—'}</td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {[r.department, r.academicYear].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          r.status === 'CONFIRMED'
                            ? 'bg-[#E6F4EA] text-[#137333] dark:bg-[#142d1f] dark:text-[#81C995]'
                            : r.status === 'WAITLISTED'
                              ? 'bg-[#FEF7E0] text-[#9a5700] dark:bg-[#352a14] dark:text-[#FDD663]'
                              : 'bg-surface-muted text-muted'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <GlassButton
                        size="sm"
                        material="tinted"
                        icon={<Check />}
                        iconPosition="start"
                        onClick={() => void toggleCheckIn(r)}
                        className={
                          r.checkedInAt
                            ? 'bg-[#137333] text-white dark:bg-[#237a47]'
                            : 'bg-surface-muted text-ink border border-line'
                        }
                      >
                        {r.checkedInAt ? 'Checked In' : 'Check In'}
                      </GlassButton>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <nav aria-label="Registration pages" className="mt-4 flex items-center gap-4">
        <GlassButton
          disabled={loading || page <= 1}
          onClick={() => void load(search, status, page - 1)}
        >
          Previous
        </GlassButton>
        <span>
          Page {page} of {pages}
        </span>
        <GlassButton
          disabled={loading || page >= pages}
          onClick={() => void load(search, status, page + 1)}
        >
          Next
        </GlassButton>
      </nav>
    </AdminShell>
  );
}
