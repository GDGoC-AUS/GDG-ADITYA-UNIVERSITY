'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Database,
  HardDrive,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck
} from 'lucide-react';
import { GlassActionButton, GlassButton } from '@/components/liquid-glass';
import { toast } from '@/components/liquid-glass/glass-toast';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiRequest } from '@/lib/admin-api';

type HealthStatus = 'healthy' | 'warning' | 'failed' | 'not_configured' | 'not_verified';

interface OperationsPayload {
  generatedAt: string;
  service: {
    name: string;
    version: string;
    nodeVersion: string;
    environment: string;
    uptimeSeconds: number;
  };
  database: {
    status: HealthStatus;
    latencyMs: number;
    pool: { max: number; sslEnabled: boolean; prepare: boolean } | null;
  };
  storage: {
    status: HealthStatus;
    provider: string;
    configured: boolean;
    s3Configured: boolean;
    supabaseConfigured: boolean;
    privateBucket: { name: string; usedBytes: number; budgetBytes: number };
    publicBucket: { name: string; usedBytes: number; budgetBytes: number };
  };
  email: {
    status: HealthStatus;
    provider: {
      configured: boolean;
      senderConfigured: boolean;
      senderAddress: string | null;
      isTestSender: boolean;
      webhookConfigured: boolean;
      supportEmail: string;
      adminEmail: string;
      replyTo: string;
    };
    stats: {
      sent: number;
      failed: number;
      pending: number;
      retryable: number;
      lastSentAt: string | null;
    };
    recentLogs: Array<{
      id: string;
      recipient: string;
      subject: string;
      template: string;
      status: string;
      attempts: number;
      lastError: string | null;
      sentAt: string | null;
      createdAt: string;
    }>;
  };
  backup: {
    status: HealthStatus;
    recordedAt: string | null;
    details: Record<string, unknown>;
  };
  counts: {
    users: number;
    events: number;
    registrations: number;
    projects: number;
    articles: number;
    announcements: number;
    contactMessages: number;
  };
  security: {
    failedLogins24h: number;
    activeSessions: number;
    recentAudit: Array<{
      id: string;
      action: string;
      entityType: string;
      ipAddress: string | null;
      occurredAt: string;
      user: { name: string; role: string } | null;
    }>;
  };
  runtime: {
    totalRequests: number;
    error4xx: number;
    error5xx: number;
    rateLimitEvents: number;
    authFailures: number;
    latencyMs: { samples: number; avg: number; p50: number; p95: number };
    recentExceptions: Array<{
      method: string;
      path: string;
      statusCode: number;
      message: string;
      timestamp: string;
    }>;
  };
}

function StatusPill({ status }: { status: HealthStatus }) {
  const styles: Record<HealthStatus, string> = {
    healthy: 'bg-[#E6F4EA] text-[#137333] dark:bg-[#142d1f] dark:text-[#81C995]',
    warning: 'bg-[#FEF7E0] text-[#9a5700] dark:bg-[#352a14] dark:text-[#FDD663]',
    failed: 'bg-[#FCE8E6] text-[#c5221f] dark:bg-[#3a1818] dark:text-[#F28B82]',
    not_configured: 'bg-surface-muted text-muted border border-line',
    not_verified: 'bg-[#FEF7E0] text-[#9a5700] dark:bg-[#352a14] dark:text-[#FDD663]'
  };
  const labels: Record<HealthStatus, string> = {
    healthy: 'Healthy',
    warning: 'Warning',
    failed: 'Failed',
    not_configured: 'Not configured',
    not_verified: 'Not verified'
  };
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** exp).toFixed(exp === 0 ? 0 : 1)} ${units[exp]}`;
}

export default function AdminOperationsPage() {
  const [data, setData] = useState<OperationsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest<OperationsPayload>('/dashboard/operations');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load operations status');
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void load();
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const retryEmails = async () => {
    const res = await apiRequest<{ attempted: number; succeeded: number; failed: number }>(
      '/dashboard/email-logs/retry',
      { method: 'POST' }
    );
    toast.success('Retry finished', {
      description: `Attempted ${res.attempted}: ${res.succeeded} sent, ${res.failed} failed.`
    });
    await load();
  };

  return (
    <AdminShell
      title="Operations & Health"
      subtitle="Live database, storage, email delivery, security, and runtime telemetry"
      actions={
        <GlassButton
          size="md"
          material="tinted"
          icon={<RefreshCw />}
          iconPosition="start"
          className="bg-surface text-ink dark:bg-surface-elevated border border-line"
          onClick={() => void load()}
        >
          Refresh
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
        <div className="text-sm text-muted">Loading live system health…</div>
      ) : (
        <div className="space-y-6">
          {/* Core Service Status Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-surface border border-line p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                  <Database className="w-4 h-4 text-[#4285F4]" /> Database
                </span>
                <StatusPill status={data.database.status} />
              </div>
              <p className="text-2xl font-bold text-ink">{data.database.latencyMs} ms</p>
              <p className="text-xs text-muted">
                Pool max {data.database.pool?.max ?? '—'} · TLS{' '}
                {data.database.pool?.sslEnabled ? 'on' : 'off'}
              </p>
            </div>

            <div className="rounded-2xl bg-surface border border-line p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                  <HardDrive className="w-4 h-4 text-[#34A853]" /> Storage ({data.storage.provider})
                </span>
                <StatusPill status={data.storage.status} />
              </div>
              <p className="text-2xl font-bold text-ink">
                {formatBytes(
                  data.storage.privateBucket.usedBytes + data.storage.publicBucket.usedBytes
                )}
              </p>
              <p className="text-xs text-muted">
                S3 {data.storage.s3Configured ? 'active' : 'off'} · Supabase{' '}
                {data.storage.supabaseConfigured ? 'configured' : 'missing'}
              </p>
            </div>

            <div className="rounded-2xl bg-surface border border-line p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                  <Mail className="w-4 h-4 text-[#EA4335]" /> Resend Email
                </span>
                <StatusPill status={data.email.status} />
              </div>
              <p className="text-2xl font-bold text-ink">
                {data.email.stats.sent} sent / {data.email.stats.failed} failed
              </p>
              <p className="text-xs text-muted">
                {data.email.provider.isTestSender
                  ? 'Test sender (onboarding@resend.dev)'
                  : data.email.provider.senderAddress || 'No sender configured'}
              </p>
            </div>

            <div className="rounded-2xl bg-surface border border-line p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                  <ShieldCheck className="w-4 h-4 text-[#FBBC04]" /> Backups
                </span>
                <StatusPill status={data.backup.status} />
              </div>
              <p className="text-lg font-bold text-ink">
                {data.backup.recordedAt
                  ? new Date(data.backup.recordedAt).toLocaleDateString('en-IN')
                  : 'No drill recorded'}
              </p>
              <p className="text-xs text-muted">See docs/OPERATIONS_AND_RECOVERY.md</p>
            </div>
          </div>

          {/* Storage Budgets + API Runtime */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-surface border border-line p-6 space-y-4">
              <h2 className="font-bold text-ink">Storage Budgets</h2>
              {[data.storage.privateBucket, data.storage.publicBucket].map((b) => {
                const pct = Math.min(100, Math.round((b.usedBytes / b.budgetBytes) * 100));
                return (
                  <div key={b.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">{b.name}</span>
                      <span className="text-muted">
                        {formatBytes(b.usedBytes)} / {formatBytes(b.budgetBytes)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full ${pct > 85 ? 'bg-[#EA4335]' : 'bg-[#4285F4]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="rounded-2xl bg-surface border border-line p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-ink inline-flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#4285F4]" /> API Runtime
                </h2>
                <span className="text-xs text-muted">
                  Process-local · v{data.service.version} · {data.service.nodeVersion} · up{' '}
                  {data.service.uptimeSeconds}s
                </span>
              </div>
              <p className="text-[11px] text-muted">
                Request counts and p50/p95 latencies are process-local (reset on restart).
                Persistent email and security audit records are stored durably in Supabase
                PostgreSQL. External Sentry error tracking: Not configured.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-surface-muted p-3">
                  <p className="text-muted">Requests</p>
                  <p className="text-base font-bold text-ink mt-0.5">
                    {data.runtime.totalRequests}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-muted p-3">
                  <p className="text-muted">p50 / p95</p>
                  <p className="text-base font-bold text-ink mt-0.5">
                    {data.runtime.latencyMs.p50} / {data.runtime.latencyMs.p95} ms
                  </p>
                </div>
                <div className="rounded-xl bg-surface-muted p-3">
                  <p className="text-muted">4xx / 5xx</p>
                  <p className="text-base font-bold text-ink mt-0.5">
                    {data.runtime.error4xx} / {data.runtime.error5xx}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-muted p-3">
                  <p className="text-muted">429 / 401</p>
                  <p className="text-base font-bold text-ink mt-0.5">
                    {data.runtime.rateLimitEvents} / {data.runtime.authFailures}
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Email Delivery Logs */}
          <section className="rounded-2xl bg-surface border border-line overflow-hidden">
            <div className="px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-ink">Email Delivery Logs</h2>
                <p className="text-xs text-muted">
                  Support: {data.email.provider.supportEmail} · Admin:{' '}
                  {data.email.provider.adminEmail} · Retryable: {data.email.stats.retryable}
                </p>
              </div>
              <GlassActionButton
                size="sm"
                material="tinted"
                icon={<Mail />}
                pendingLabel="Retrying"
                successLabel="Done"
                errorLabel="Failed"
                resetAfter={1800}
                className="bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1a2944] dark:text-[#8AB4F8]"
                onAction={retryEmails}
              >
                Retry Failed
              </GlassActionButton>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Recipient</th>
                    <th className="px-4 py-2.5 text-left">Template</th>
                    <th className="px-4 py-2.5 text-left">Status</th>
                    <th className="px-4 py-2.5 text-left">Attempts</th>
                    <th className="px-4 py-2.5 text-left">Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.email.recentLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-muted">
                        No email logs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data.email.recentLogs.slice(0, 15).map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2.5 text-ink">{log.recipient}</td>
                        <td className="px-4 py-2.5 text-muted">{log.template}</td>
                        <td className="px-4 py-2.5 font-semibold text-ink">{log.status}</td>
                        <td className="px-4 py-2.5 text-muted">{log.attempts}</td>
                        <td className="px-4 py-2.5 text-[#c5221f] dark:text-[#F28B82] max-w-xs truncate">
                          {log.lastError || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Security & Audit */}
          <section className="rounded-2xl bg-surface border border-line overflow-hidden">
            <div className="px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-ink inline-flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#9a5700]" /> Security &amp; Audit Events
              </h2>
              <span className="text-xs text-muted">
                Failed logins (24h): {data.security.failedLogins24h} · Active sessions:{' '}
                {data.security.activeSessions}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Action</th>
                    <th className="px-4 py-2.5 text-left">Entity</th>
                    <th className="px-4 py-2.5 text-left">Actor</th>
                    <th className="px-4 py-2.5 text-left">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.security.recentAudit.slice(0, 12).map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 font-medium text-ink">{a.action}</td>
                      <td className="px-4 py-2.5 text-muted">{a.entityType}</td>
                      <td className="px-4 py-2.5 text-muted">
                        {a.user ? `${a.user.name} (${a.user.role})` : 'System'}
                      </td>
                      <td className="px-4 py-2.5 text-muted">
                        {new Date(a.occurredAt).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </AdminShell>
  );
}
