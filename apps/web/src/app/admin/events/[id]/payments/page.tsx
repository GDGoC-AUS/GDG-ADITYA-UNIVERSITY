'use client';

import { use, useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { fetchEventPayments, refundPayment, getSessionToken, ApiPayment } from '@/lib/api';

export default function EventPaymentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [payments, setPayments] = useState<ApiPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [refundingId, setRefundingId] = useState<string | null>(null);

  async function loadPayments() {
    setLoading(true);
    setError('');
    try {
      const data = await fetchEventPayments(id, getSessionToken());
      setPayments((data as ApiPayment[]) || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load payments.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPayments();
  }, [id]);

  async function handleRefund(paymentId: string, amount: string | number) {
    const reason = window.prompt(
      `Issue refund for payment ${paymentId} (₹${amount})? Enter reason for refund:`
    );
    if (reason === null) return; // Cancelled prompt

    setRefundingId(paymentId);
    setError('');
    setSuccess('');
    try {
      await refundPayment(paymentId, reason || 'Organizer refund', getSessionToken());
      setSuccess(`Payment ${paymentId} has been successfully refunded.`);
      await loadPayments();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Refund failed.');
    } finally {
      setRefundingId(null);
    }
  }

  // Summary Metrics
  const metrics = useMemo(() => {
    let totalRevenue = 0;
    let successfulCount = 0;
    let pendingCount = 0;
    let refundedCount = 0;
    let failedCount = 0;

    payments.forEach((p) => {
      const amt = Number(p.amount) || 0;
      if (p.status === 'SUCCESS') {
        totalRevenue += amt;
        successfulCount++;
      } else if (p.status === 'PAYMENT_PENDING' || p.status === 'CREATED') {
        pendingCount++;
      } else if (p.status === 'REFUNDED') {
        refundedCount++;
      } else if (p.status === 'FAILED') {
        failedCount++;
      }
    });

    return {
      totalRevenue,
      successfulCount,
      pendingCount,
      refundedCount,
      failedCount,
      totalCount: payments.length
    };
  }, [payments]);

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    if (statusFilter === 'ALL') return payments;
    return payments.filter((p) => p.status === statusFilter);
  }, [payments, statusFilter]);

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl p-8 text-center text-gray-400">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
        <p className="mt-4">Loading event payments…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-8 p-6 md:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href={`/admin/events/${id}`}
              className="text-xs font-semibold text-blue-400 hover:underline"
            >
              ← Back to Event
            </Link>
          </div>
          <h1 className="text-3xl font-bold text-white">Event Payments & Revenue</h1>
          <p className="mt-1 text-sm text-gray-400">
            Authoritative gateway transaction records, status ledger, and refund management.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/admin/events/${id}/registrations`}
            className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-xs font-medium text-gray-300 hover:bg-gray-700"
          >
            Registrations
          </Link>
          <button
            onClick={() => void loadPayments()}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500"
          >
            Refresh Data
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-400">
          {success}
        </div>
      ) : null}

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-800 bg-[#151b2e] p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
            Total Revenue
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-400">
            ₹{metrics.totalRevenue.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-gray-500">{metrics.successfulCount} paid orders</p>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#151b2e] p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
            Successful Orders
          </p>
          <p className="mt-2 text-2xl font-bold text-white">{metrics.successfulCount}</p>
          <p className="mt-1 text-xs text-emerald-400">
            {metrics.totalCount
              ? Math.round((metrics.successfulCount / metrics.totalCount) * 100)
              : 0}
            % completion rate
          </p>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#151b2e] p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
            Pending / In-Flight
          </p>
          <p className="mt-2 text-2xl font-bold text-yellow-400">{metrics.pendingCount}</p>
          <p className="mt-1 text-xs text-gray-500">Awaiting payment verification</p>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#151b2e] p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
            Refunded / Failed
          </p>
          <p className="mt-2 text-2xl font-bold text-rose-400">
            {metrics.refundedCount} / {metrics.failedCount}
          </p>
          <p className="mt-1 text-xs text-gray-500">{metrics.refundedCount} refunds issued</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-800 pb-3">
        {['ALL', 'SUCCESS', 'PAYMENT_PENDING', 'FAILED', 'REFUNDED'].map((filter) => (
          <button
            key={filter}
            onClick={() => setStatusFilter(filter)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === filter
                ? 'bg-blue-600 text-white'
                : 'border border-gray-800 bg-gray-900 text-gray-400 hover:text-white'
            }`}
          >
            {filter === 'ALL' ? 'All Payments' : filter.replace('_', ' ')}
          </button>
        ))}
        <span className="ml-auto text-xs text-gray-400">
          Showing {filteredPayments.length} of {payments.length} payments
        </span>
      </div>

      {/* Payments Table */}
      {!filteredPayments.length ? (
        <div className="rounded-xl border border-dashed border-gray-800 p-12 text-center text-gray-400">
          <p className="text-base font-medium">No payment records found.</p>
          <p className="mt-1 text-xs text-gray-500">
            Transactions will appear here when participants initiate or complete payments.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-800 bg-[#151b2e]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-gray-800 bg-gray-900/50 text-gray-400 uppercase tracking-wider">
                <th className="p-3">Order ID / Gateway Ref</th>
                <th className="p-3">Participant</th>
                <th className="p-3">Reg #</th>
                <th className="p-3">Amount</th>
                <th className="p-3">Status</th>
                <th className="p-3">Date</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-200">
              {filteredPayments.map((item) => {
                const statusStyles: Record<string, string> = {
                  SUCCESS: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
                  PAYMENT_PENDING: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30',
                  CREATED: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30',
                  FAILED: 'bg-red-500/10 text-red-400 border-red-500/30',
                  REFUNDED: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
                  REFUND_PENDING: 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                };
                const badge =
                  statusStyles[item.status] || 'bg-gray-500/10 text-gray-400 border-gray-500/30';

                return (
                  <tr key={item.id} className="hover:bg-gray-800/30">
                    <td className="p-3 font-mono">
                      <div className="font-semibold text-white">
                        {item.gatewayOrderId || item.id.slice(0, 12)}
                      </div>
                      {item.gatewayPaymentId ? (
                        <div className="text-[10px] text-gray-400">Tx: {item.gatewayPaymentId}</div>
                      ) : null}
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-white">{item.user?.name || '—'}</div>
                      <div className="text-gray-400">{item.user?.email || '—'}</div>
                    </td>
                    <td className="p-3 font-mono">
                      {item.registration?.registrationNumber ||
                        item.registration?.id?.slice(0, 8) ||
                        '—'}
                    </td>
                    <td className="p-3 font-semibold text-white">
                      ₹{Number(item.amount).toFixed(2)}
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${badge}`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="p-3 text-gray-400">
                      {item.paidAt
                        ? new Date(item.paidAt).toLocaleString()
                        : new Date(item.createdAt).toLocaleString()}
                    </td>
                    <td className="p-3 text-right">
                      {item.status === 'SUCCESS' ? (
                        <button
                          disabled={refundingId === item.id}
                          onClick={() => void handleRefund(item.id, item.amount)}
                          className="rounded border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-[11px] font-semibold text-purple-400 hover:bg-purple-500/20 disabled:opacity-50"
                        >
                          {refundingId === item.id ? 'Refunding…' : 'Refund'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-gray-500">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
