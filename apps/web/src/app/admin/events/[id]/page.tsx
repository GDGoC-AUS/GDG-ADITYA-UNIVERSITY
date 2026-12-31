'use client';

import { registrationTransition } from '@/lib/event-status';

import { use, useEffect, useState } from 'react';
import { fetchManagementEvent, getSessionToken, updateEventStatus } from '@/lib/api';
import type { ApiEvent } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Draft', color: 'text-zinc-400 bg-zinc-800/60 border-zinc-700' },
  PUBLISHED: { label: 'Published', color: 'text-blue-400 bg-blue-900/30 border-blue-700/50' },
  REGISTRATION_OPEN: {
    label: 'Registration Open',
    color: 'text-emerald-400 bg-emerald-900/30 border-emerald-700/50'
  },
  REGISTRATION_CLOSED: {
    label: 'Registration Closed',
    color: 'text-amber-400 bg-amber-900/30 border-amber-700/50'
  },
  ONGOING: { label: 'Ongoing', color: 'text-purple-400 bg-purple-900/30 border-purple-700/50' },
  COMPLETED: { label: 'Completed', color: 'text-sky-400 bg-sky-900/30 border-sky-700/50' },
  CANCELLED: { label: 'Cancelled', color: 'text-red-400 bg-red-900/30 border-red-700/50' }
};

const MODE_ICON: Record<string, string> = {
  ONLINE: '💻',
  OFFLINE: '🏢',
  HYBRID: '🌐'
};

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [event, setEvent] = useState<ApiEvent | null>(null);
  const [error, setError] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);

  useEffect(() => {
    void fetchManagementEvent(id, getSessionToken())
      .then((e) => setEvent(e))
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to load event.'));
  }, [id]);

  async function toggleStatus() {
    if (!event) return;
    const next = registrationTransition(event.status);
    if (!next) return;
    setStatusUpdating(true);
    try {
      setEvent(await updateEventStatus(id, next, getSessionToken()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update status.');
    } finally {
      setStatusUpdating(false);
    }
  }

  if (error) {
    return (
      <main className="flex items-center justify-center min-h-[60vh] px-4">
        <div className="bg-red-950/40 border border-red-800/60 rounded-2xl p-8 text-center max-w-md">
          <span className="text-4xl block mb-3">⚠️</span>
          <h2 className="text-lg font-semibold text-red-300 mb-1">Failed to load event</h2>
          <p className="text-sm text-red-400/80">{error}</p>
          <Link
            href="/admin/events"
            className="mt-4 inline-block text-xs text-zinc-400 hover:text-white transition"
          >
            ← Back to Events
          </Link>
        </div>
      </main>
    );
  }

  if (!event) {
    return (
      <main className="flex items-center justify-center min-h-[60vh]">
        <div className="text-zinc-400 animate-pulse text-sm">Loading event details…</div>
      </main>
    );
  }

  const statusInfo = STATUS_LABELS[event.status] || {
    label: event.status,
    color: 'text-zinc-400 bg-zinc-800/60 border-zinc-700'
  };

  const fee =
    event.fee && Number(event.fee) > 0 ? `₹${Number(event.fee).toLocaleString('en-IN')}` : 'Free';

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Breadcrumb + Header */}
      <div className="space-y-3">
        <Link
          href="/admin/events"
          className="text-xs text-zinc-500 hover:text-zinc-300 transition flex items-center gap-1"
        >
          ← All Events
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${statusInfo.color}`}
              >
                {statusInfo.label}
              </span>
              <span className="text-xs text-zinc-500 font-mono bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded">
                {event.slug}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white leading-tight truncate">
              {event.title}
            </h1>
            {event.shortDescription && (
              <p className="text-sm text-zinc-400 max-w-2xl">{event.shortDescription}</p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => router.push(`/admin/events/${id}/edit`)}
              className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white text-xs px-3 py-2 rounded-lg transition font-medium flex items-center gap-1.5"
            >
              ✏️ Edit
            </button>
            <button
              onClick={() => void toggleStatus()}
              disabled={statusUpdating || !registrationTransition(event.status)}
              className={`text-xs px-3 py-2 rounded-lg transition font-medium border disabled:opacity-60 ${
                event.status === 'REGISTRATION_OPEN'
                  ? 'bg-amber-900/30 hover:bg-amber-900/50 border-amber-700/50 text-amber-300'
                  : 'bg-emerald-900/30 hover:bg-emerald-900/50 border-emerald-700/50 text-emerald-300'
              }`}
            >
              {statusUpdating
                ? 'Updating…'
                : event.status === 'REGISTRATION_OPEN'
                  ? '🔒 Close Registration'
                  : registrationTransition(event.status)
                    ? '🔓 Open Registration'
                    : 'Registration unavailable'}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4">
          <span className="text-xs text-zinc-400 block mb-1">Registrations</span>
          <span className="text-2xl font-bold text-white">
            {event._count?.registrations ?? '—'}
          </span>
          <span className="text-[10px] text-zinc-600 block">Total signups</span>
        </div>
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4">
          <span className="text-xs text-zinc-400 block mb-1">Teams</span>
          <span className="text-2xl font-bold text-white">{event._count?.teams ?? '—'}</span>
          <span className="text-[10px] text-zinc-600 block">Registered teams</span>
        </div>
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4">
          <span className="text-xs text-zinc-400 block mb-1">Capacity</span>
          <span className="text-2xl font-bold text-white">{event.capacity ?? '∞'}</span>
          <span className="text-[10px] text-zinc-600 block">
            {event.capacityType === 'TEAMS' ? 'Team slots' : 'Participant seats'}
          </span>
        </div>
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4">
          <span className="text-xs text-zinc-400 block mb-1">Entry Fee</span>
          <span className="text-2xl font-bold text-white">{fee}</span>
          <span className="text-[10px] text-zinc-600 block">Per registration</span>
        </div>
      </div>

      {/* Two column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Event Details */}
        <div className="lg:col-span-2 space-y-4">
          {/* Metadata Card */}
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-zinc-300 border-b border-zinc-800 pb-2">
              Event Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-xs text-zinc-500 block mb-0.5">Event Type</span>
                <span className="text-white font-medium capitalize">
                  {event.eventType.replace(/_/g, ' ').toLowerCase()}
                </span>
              </div>
              <div>
                <span className="text-xs text-zinc-500 block mb-0.5">Mode</span>
                <span className="text-white font-medium">
                  {MODE_ICON[event.mode]} {event.mode.charAt(0) + event.mode.slice(1).toLowerCase()}
                </span>
              </div>
              <div>
                <span className="text-xs text-zinc-500 block mb-0.5">Registration Opens</span>
                <span className="text-white">{formatDate(event.registrationOpenAt)}</span>
              </div>
              <div>
                <span className="text-xs text-zinc-500 block mb-0.5">Registration Closes</span>
                <span className="text-white">{formatDate(event.registrationCloseAt)}</span>
              </div>
              {event.minTeamSize && (
                <div>
                  <span className="text-xs text-zinc-500 block mb-0.5">Team Size</span>
                  <span className="text-white">
                    {event.minTeamSize}–{event.maxTeamSize ?? '∞'} members
                  </span>
                </div>
              )}
            </div>

            {event.description && (
              <div className="pt-2 border-t border-zinc-800">
                <span className="text-xs text-zinc-500 block mb-1.5">Description</span>
                <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap">
                  {event.description}
                </p>
              </div>
            )}
          </div>

          {/* Venue Card */}
          {event.venue && (
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-6 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-300 border-b border-zinc-800 pb-2">
                🏢 Venue
              </h2>
              <div className="text-sm space-y-1">
                <div className="font-semibold text-white text-base">{event.venue.name}</div>
                {event.venue.address && <div className="text-zinc-400">{event.venue.address}</div>}
                <div className="flex flex-wrap gap-3 text-zinc-500 text-xs pt-1">
                  {event.venue.building && <span>Building: {event.venue.building}</span>}
                  {event.venue.floor && <span>Floor: {event.venue.floor}</span>}
                  {event.venue.room && <span>Room: {event.venue.room}</span>}
                </div>
                {event.venue.mapsUrl && (
                  <a
                    href={event.venue.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition pt-1"
                  >
                    📍 Open in Maps →
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Speakers */}
          {event.eventSpeakers && event.eventSpeakers.length > 0 && (
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-6 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-300 border-b border-zinc-800 pb-2">
                🎤 Speakers
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {event.eventSpeakers.map((es) => (
                  <div
                    key={es.id}
                    className="flex items-center gap-3 bg-zinc-950/60 border border-zinc-800 rounded-xl p-3"
                  >
                    {es.speaker.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={es.speaker.photo}
                        alt={es.speaker.name}
                        className="w-10 h-10 rounded-full object-cover border border-zinc-700"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-lg">
                        👤
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-white text-sm truncate">
                        {es.speaker.name}
                      </div>
                      {es.speaker.designation && (
                        <div className="text-xs text-zinc-500 truncate">
                          {es.speaker.designation}
                        </div>
                      )}
                      {es.topic && (
                        <div className="text-xs text-blue-400/80 truncate">{es.topic}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Operations Panel */}
        <div className="space-y-4">
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-zinc-300 border-b border-zinc-800 pb-2">
              Operations
            </h2>

            <button
              onClick={() => router.push(`/admin/events/${id}/checkin`)}
              className="w-full flex items-center gap-3 bg-emerald-900/20 hover:bg-emerald-900/40 border border-emerald-700/40 hover:border-emerald-600/60 text-left rounded-xl p-4 transition group"
            >
              <span className="text-2xl">🎟️</span>
              <div className="min-w-0">
                <div className="font-semibold text-emerald-300 text-sm group-hover:text-emerald-200">
                  Check-In & Operations
                </div>
                <div className="text-xs text-zinc-500">
                  QR scanner, live feed, attendee directory
                </div>
              </div>
            </button>

            <button
              onClick={() => router.push(`/admin/events/${id}/registrations`)}
              className="w-full flex items-center gap-3 bg-zinc-900/60 hover:bg-zinc-800/60 border border-zinc-800 hover:border-zinc-700 text-left rounded-xl p-4 transition group"
            >
              <span className="text-2xl">📋</span>
              <div className="min-w-0">
                <div className="font-semibold text-white text-sm">Registrations</div>
                <div className="text-xs text-zinc-500">
                  {event._count?.registrations ?? 0} total signups
                </div>
              </div>
            </button>

            <button
              onClick={() => router.push(`/admin/events/${id}/payments`)}
              className="w-full flex items-center gap-3 bg-blue-900/20 hover:bg-blue-900/30 border border-blue-800/40 hover:border-blue-700/50 text-left rounded-xl p-4 transition group"
            >
              <span className="text-2xl">💳</span>
              <div className="min-w-0">
                <div className="font-semibold text-blue-300 text-sm group-hover:text-blue-200">
                  Payments
                </div>
                <div className="text-xs text-zinc-500">Revenue & refund management</div>
              </div>
            </button>

            <button
              onClick={() => router.push(`/admin/events/${id}/teams`)}
              className="w-full flex items-center gap-3 bg-zinc-900/60 hover:bg-zinc-800/60 border border-zinc-800 hover:border-zinc-700 text-left rounded-xl p-4 transition group"
            >
              <span className="text-2xl">👥</span>
              <div className="min-w-0">
                <div className="font-semibold text-white text-sm">Teams</div>
                <div className="text-xs text-zinc-500">
                  {event._count?.teams ?? 0} teams registered
                </div>
              </div>
            </button>
          </div>

          {/* Links */}
          {event.links && event.links.length > 0 && (
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-300 border-b border-zinc-800 pb-2">
                🔗 Links
              </h2>
              <div className="space-y-2">
                {event.links.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between text-sm text-blue-400 hover:text-blue-300 transition group"
                  >
                    <span className="truncate">{link.label}</span>
                    <span className="text-zinc-600 group-hover:text-zinc-400 text-xs ml-2 shrink-0">
                      →
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Cover Image */}
          {event.coverImage && (
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={event.coverImage} alt={event.title} className="w-full h-40 object-cover" />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
