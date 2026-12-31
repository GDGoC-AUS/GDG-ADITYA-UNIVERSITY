'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Mail, MessageSquare, Plus, RefreshCw, TicketCheck, Users } from 'lucide-react';
import { GlassActionButton, GlassButton, GlassCounter } from '@/components/liquid-glass';
import { toast } from '@/components/liquid-glass/glass-toast';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiRequest } from '@/lib/admin-api';

interface OverviewResponse {
  metrics: {
    totalPublishedEvents: number;
    upcomingEvents: number;
    totalRegistrations: number;
    confirmedRegistrations: number;
    waitlistedRegistrations: number;
    checkedInCount: number;
    teamCount: number;
    projectCount: number;
    articleCount: number;
    unreadMessages: number;
  };
  recentRegistrations: Array<{
    id: string;
    registrationNumber: string | null;
    name: string;
    email: string;
    department: string | null;
    academicYear: string | null;
    status: string;
    createdAt: string;
    event: { id: string; title: string };
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    occurredAt: string;
    user: { name: string; role: string };
  }>;
  registrationByEvent: Array<{
    id: string;
    title: string;
    status: string;
    capacity: number | null;
    registered: number;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const res = await apiRequest<OverviewResponse>('/dashboard/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const retryEmails = async () => {
    await apiRequest('/dashboard/email-logs/retry', { method: 'POST' });
    toast.success('Email retry queued');
  };

  const cards = data
    ? [
        {
          label: 'Published Events',
          value: data.metrics.totalPublishedEvents,
          icon: Calendar,
          color: 'text-[#1967d2] bg-[#E8F0FE] dark:bg-[#1a2944] dark:text-[#8AB4F8]'
        },
        {
          label: 'Upcoming Events',
          value: data.metrics.upcomingEvents,
          icon: Calendar,
          color: 'text-[#137333] bg-[#E6F4EA] dark:bg-[#142d1f] dark:text-[#81C995]'
        },
        {
          label: 'Total Registrations',
          value: data.metrics.totalRegistrations,
          icon: TicketCheck,
          color: 'text-[#c5221f] bg-[#FCE8E6] dark:bg-[#3a1c1c] dark:text-[#F28B82]'
        },
        {
          label: 'Team Members',
          value: data.metrics.teamCount,
          icon: Users,
          color: 'text-[#1967d2] bg-[#E8F0FE] dark:bg-[#1a2944] dark:text-[#8AB4F8]'
        },
        {
          label: 'Unread Messages',
          value: data.metrics.unreadMessages,
          icon: MessageSquare,
          color: 'text-[#9a5700] bg-[#FEF7E0] dark:bg-[#352a14] dark:text-[#FDD663]'
        }
      ]
    : [];

  return (
    <AdminShell
      title="Dashboard"
      subtitle="Chapter overview, recent registrations, and activity"
      actions={
        <GlassButton
          asChild
          size="md"
          material="tinted"
          icon={<Plus />}
          iconPosition="start"
          className="bg-[#1a73e8] text-white"
        >
          <Link href="/admin/events/new">New Event</Link>
        </GlassButton>
      }
    >
      {error && (
        <div
          role="alert"
          className="mb-6 rounded-xl bg-[#FCE8E6] border border-[#f5c2c0] dark:bg-[#3a1818] dark:border-[#6e2a2a] px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
        >
          {error}
        </div>
      )}

      {!data ? (
        <div className="text-sm text-muted">Loading overview…</div>
      ) : (
        <div className="space-y-6">
          {/* Metric cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {cards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-2xl bg-surface border border-line p-5 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-medium text-muted">{card.label}</p>
                    <p className="text-2xl font-bold text-ink mt-1">
                      <GlassCounter value={card.value} />
                    </p>
                  </div>
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.color}`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Registrations per Event Bar Chart */}
            <section className="lg:col-span-7 rounded-2xl bg-surface border border-line p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-ink">Registrations by Event</h2>
                <Link
                  href="/admin/events"
                  className="text-xs font-medium text-[#1967d2] dark:text-[#8AB4F8] hover:underline"
                >
                  Manage Events
                </Link>
              </div>
              {data.registrationByEvent.length === 0 ? (
                <p className="text-sm text-muted">No events created yet.</p>
              ) : (
                <div className="space-y-4">
                  {data.registrationByEvent.map((ev) => {
                    const max =
                      ev.capacity ||
                      Math.max(...data.registrationByEvent.map((x) => x.registered), 1);
                    const pct = Math.min(Math.round((ev.registered / max) * 100), 100);
                    return (
                      <div key={ev.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-ink truncate pr-4">{ev.title}</span>
                          <span className="text-muted shrink-0">
                            {ev.registered}
                            {ev.capacity ? ` / ${ev.capacity}` : ''}
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-surface-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#4285F4] dark:bg-[#669DF6]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Recent Activity + Email Retry */}
            <section className="lg:col-span-5 rounded-2xl bg-surface border border-line p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-ink">Recent Activity</h2>
                <GlassActionButton
                  size="sm"
                  material="tinted"
                  icon={<Mail />}
                  pendingLabel="Retrying"
                  successLabel="Queued"
                  errorLabel="Failed"
                  resetAfter={2000}
                  className="bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1a2944] dark:text-[#8AB4F8]"
                  onAction={retryEmails}
                  onActionError={(err) => {
                    toast.error('Retry failed', {
                      description: err instanceof Error ? err.message : 'Unable to retry emails'
                    });
                  }}
                >
                  Retry Emails
                </GlassActionButton>
              </div>
              {data.recentActivity.length === 0 ? (
                <p className="text-sm text-muted">No activity recorded yet.</p>
              ) : (
                <ul className="space-y-3">
                  {data.recentActivity.slice(0, 8).map((log) => (
                    <li
                      key={log.id}
                      className="text-xs border-b last:border-b-0 border-line pb-2.5"
                    >
                      <p className="font-medium text-ink">
                        {log.user.name}{' '}
                        <span className="font-normal text-muted">
                          · {log.action.replace(/_/g, ' ').toLowerCase()}
                        </span>
                      </p>
                      <p className="text-muted mt-0.5">
                        {new Date(log.occurredAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Recent Registrations */}
          <section className="rounded-2xl bg-surface border border-line overflow-hidden">
            <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-3">
              <h2 className="font-bold text-ink">Recent Registrations</h2>
              <div className="flex items-center gap-2">
                <GlassButton
                  size="sm"
                  material="tinted"
                  icon={<RefreshCw />}
                  iconPosition="start"
                  className="bg-surface-muted text-ink border border-line"
                  onClick={() => void load()}
                >
                  Refresh
                </GlassButton>
                <GlassButton
                  asChild
                  size="sm"
                  material="tinted"
                  className="bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1a2944] dark:text-[#8AB4F8]"
                >
                  <Link href="/admin/registrations">View All</Link>
                </GlassButton>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted text-xs text-muted uppercase">
                  <tr>
                    <th className="px-5 py-3 text-left font-semibold">Attendee</th>
                    <th className="px-5 py-3 text-left font-semibold">Event</th>
                    <th className="px-5 py-3 text-left font-semibold">Department</th>
                    <th className="px-5 py-3 text-left font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.recentRegistrations.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-8 text-center text-muted">
                        No registrations yet.
                      </td>
                    </tr>
                  ) : (
                    data.recentRegistrations.map((r) => (
                      <tr key={r.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-ink">{r.name}</p>
                          <p className="text-xs text-muted">{r.email}</p>
                        </td>
                        <td className="px-5 py-3 text-ink/90">{r.event.title}</td>
                        <td className="px-5 py-3 text-muted">
                          {[r.department, r.academicYear].filter(Boolean).join(' · ') || '—'}
                        </td>
                        <td className="px-5 py-3">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E6F4EA] text-[#137333] dark:bg-[#142d1f] dark:text-[#81C995]">
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </AdminShell>
  );
}
