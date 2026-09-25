'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  archiveEvent,
  fetchManagementEvents,
  getSessionToken,
  updateEventStatus,
  ManagementEventListResponse
} from '@/lib/api';
import { useRouter } from 'next/navigation';

// ── Status metadata ────────────────────────────────────────────────────────
const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  REGISTRATION_OPEN: 'Reg. Open',
  REGISTRATION_CLOSED: 'Reg. Closed',
  ONGOING: 'Ongoing',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled'
};

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-700',
  PUBLISHED: 'bg-blue-100 text-blue-700',
  REGISTRATION_OPEN: 'bg-green-100 text-green-700',
  REGISTRATION_CLOSED: 'bg-yellow-100 text-yellow-700',
  ONGOING: 'bg-purple-100 text-purple-700',
  COMPLETED: 'bg-slate-100 text-slate-700',
  CANCELLED: 'bg-red-100 text-red-700'
};

// Valid transitions (mirroring backend logic — UI-only for display; server enforces)
const NEXT_STATUSES: Record<string, string[]> = {
  DRAFT: ['PUBLISHED', 'CANCELLED'],
  PUBLISHED: ['REGISTRATION_OPEN', 'DRAFT', 'CANCELLED'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED', 'ONGOING', 'CANCELLED'],
  REGISTRATION_CLOSED: ['ONGOING', 'CANCELLED'],
  ONGOING: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: ['DRAFT']
};

type ManagedEvent = ManagementEventListResponse['events'][number];

// ── Component ──────────────────────────────────────────────────────────────
export default function AdminEventsPage() {
  const router = useRouter();

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState('desc');

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Data
  const [events, setEvents] = useState<ManagedEvent[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = useCallback(
    async (pg = page) => {
      setState('loading');
      setMessage('');
      try {
        const res = await fetchManagementEvents(getSessionToken(), {
          search: search || undefined,
          status: statusFilter || undefined,
          eventType: typeFilter || undefined,
          page: pg,
          limit: 15,
          sortBy,
          sortDir
        });
        setEvents(res.events);
        setTotalPages(res.pagination.pages);
        setTotal(res.pagination.total);
        setState('ready');
      } catch (e) {
        setState('error');
        setMessage(e instanceof Error ? e.message : 'Unable to load events.');
      }
    },
    [search, statusFilter, typeFilter, sortBy, sortDir, page]
  );

  useEffect(() => {
    void load(1);
    setPage(1);
  }, [search, statusFilter, typeFilter, sortBy, sortDir]);

  useEffect(() => {
    void load(page);
  }, [page]);

  async function changeStatus(event: ManagedEvent, status: string) {
    setActionLoading(event.id + status);
    try {
      await updateEventStatus(event.id, status, getSessionToken());
      await load(page);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Unable to update event.');
    } finally {
      setActionLoading(null);
    }
  }

  async function archive(id: string) {
    if (!window.confirm('Archive this event? It will be hidden from all lists.')) return;
    setActionLoading(id + 'archive');
    try {
      await archiveEvent(id, getSessionToken());
      await load(page);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Unable to archive event.');
    } finally {
      setActionLoading(null);
    }
  }

  function toggleSort(field: string) {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  }

  const SortIcon = ({ field }: { field: string }) =>
    sortBy === field ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ' ⇅';

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      {/* ─── Header ─────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Manage Events</h1>
          {state === 'ready' && (
            <p className="mt-1 text-sm text-gray-500">
              {total} event{total !== 1 ? 's' : ''} total
            </p>
          )}
        </div>
        <button
          id="btn-new-event"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 active:scale-95"
          onClick={() => router.push('/admin/events/new')}
        >
          + New event
        </button>
      </div>

      {/* ─── Filters ────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-gray-50 p-4">
        <input
          id="filter-search"
          type="search"
          placeholder="Search events…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-w-[200px] flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <select
          id="filter-status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABELS).map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>
        <select
          id="filter-type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All types</option>
          {[
            'WORKSHOP',
            'HACKATHON',
            'TALK',
            'SEMINAR',
            'BOOTCAMP',
            'COMPETITION',
            'MEETUP',
            'OTHER'
          ].map((t) => (
            <option key={t} value={t}>
              {t.charAt(0) + t.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
        {(search || statusFilter || typeFilter) && (
          <button
            id="btn-clear-filters"
            className="rounded-lg border px-3 py-2 text-sm text-gray-500 hover:text-gray-800"
            onClick={() => {
              setSearch('');
              setStatusFilter('');
              setTypeFilter('');
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {/* ─── Error banner ───────────────────────────────────────── */}
      {message && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {message}
        </div>
      )}

      {/* ─── Table ──────────────────────────────────────────────── */}
      {state === 'loading' && (
        <div className="flex items-center justify-center py-20 text-gray-400">
          <svg className="mr-2 h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
          </svg>
          Loading…
        </div>
      )}

      {state === 'ready' && events.length === 0 && (
        <div className="rounded-xl border border-dashed py-16 text-center text-gray-400">
          <p className="text-lg">No events found.</p>
          {(search || statusFilter || typeFilter) && (
            <p className="mt-1 text-sm">Try adjusting your filters.</p>
          )}
        </div>
      )}

      {state === 'ready' && events.length > 0 && (
        <div className="overflow-x-auto rounded-xl border shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
              <tr>
                <th
                  className="cursor-pointer px-4 py-3 text-left hover:text-gray-800"
                  onClick={() => toggleSort('title')}
                >
                  Title
                  <SortIcon field="title" />
                </th>
                <th
                  className="cursor-pointer px-4 py-3 text-left hover:text-gray-800"
                  onClick={() => toggleSort('eventType')}
                >
                  Type
                  <SortIcon field="eventType" />
                </th>
                <th
                  className="cursor-pointer px-4 py-3 text-left hover:text-gray-800"
                  onClick={() => toggleSort('status')}
                >
                  Status
                  <SortIcon field="status" />
                </th>
                <th className="px-4 py-3 text-left">Registrations</th>
                <th className="px-4 py-3 text-left">Capacity</th>
                <th
                  className="cursor-pointer px-4 py-3 text-left hover:text-gray-800"
                  onClick={() => toggleSort('createdAt')}
                >
                  Created
                  <SortIcon field="createdAt" />
                </th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {events.map((ev) => (
                <tr key={ev.id} className="transition-colors hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">
                    <button
                      className="text-left hover:underline"
                      onClick={() => router.push(`/admin/events/${ev.id}`)}
                    >
                      {ev.title}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{ev.eventType}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLORS[ev.status] ?? 'bg-gray-100 text-gray-600'}`}
                    >
                      {STATUS_LABELS[ev.status] ?? ev.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{ev._count?.registrations ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-600">{ev.capacity ?? 'Unlimited'}</td>
                  <td className="px-4 py-3 text-gray-500">
                    {/* createdAt not in base ApiEvent type but returned by API */}
                    {'createdAt' in ev
                      ? new Date(
                          String((ev as Record<string, unknown>).createdAt)
                        ).toLocaleDateString()
                      : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        id={`btn-view-${ev.id}`}
                        className="rounded border px-2.5 py-1 text-xs hover:bg-gray-100"
                        onClick={() => router.push(`/admin/events/${ev.id}`)}
                      >
                        View
                      </button>
                      <button
                        id={`btn-edit-${ev.id}`}
                        className="rounded border px-2.5 py-1 text-xs hover:bg-gray-100"
                        onClick={() => router.push(`/admin/events/${ev.id}/edit`)}
                      >
                        Edit
                      </button>
                      {/* Lifecycle transitions */}
                      {(NEXT_STATUSES[ev.status] ?? []).map((next) => (
                        <button
                          key={next}
                          id={`btn-status-${ev.id}-${next}`}
                          disabled={actionLoading === ev.id + next}
                          className="rounded border px-2.5 py-1 text-xs transition hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
                          onClick={() => void changeStatus(ev, next)}
                        >
                          {actionLoading === ev.id + next ? '…' : STATUS_LABELS[next]}
                        </button>
                      ))}
                      {ev.status !== 'COMPLETED' && ev.status !== 'ONGOING' && (
                        <button
                          id={`btn-archive-${ev.id}`}
                          disabled={actionLoading === ev.id + 'archive'}
                          className="rounded border px-2.5 py-1 text-xs text-red-600 transition hover:bg-red-50 hover:border-red-300 disabled:opacity-50"
                          onClick={() => void archive(ev.id)}
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── Pagination ─────────────────────────────────────────── */}
      {state === 'ready' && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            id="btn-prev-page"
            disabled={page <= 1}
            className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-40"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            ← Prev
          </button>
          <span className="text-sm text-gray-500">
            Page {page} of {totalPages}
          </span>
          <button
            id="btn-next-page"
            disabled={page >= totalPages}
            className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-40"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next →
          </button>
        </div>
      )}
    </main>
  );
}
