'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import AdminEventForm from '@/components/events/AdminEventForm';
import { fetchManagementEvent, getSessionToken, type ApiEvent } from '@/lib/api';

export default function AdminEditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [event, setEvent] = useState<ApiEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchManagementEvent(id, getSessionToken())
      .then(setEvent)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Unable to load event')
      );
  }, [id]);

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            {event?.title ? `Edit: ${event.title}` : 'Edit event'}
          </h1>
          <p className="mt-1 text-sm text-[#6d706f]">
            Update details, schedule, venue, and cover imagery.
          </p>
        </div>
        <Link
          href="/admin/events"
          className="inline-flex items-center gap-2 rounded border border-[#d7d8d2] bg-white px-4 py-2 text-sm font-semibold text-[#101114] hover:border-[#101114]"
        >
          <ArrowLeft size={15} /> Back to events
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}
      {!event && !error ? <p className="text-sm text-[#6d706f]">Loading event…</p> : null}
      {event ? (
        <AdminEventForm
          event={event as unknown as Record<string, unknown>}
          onSaved={(savedId) => router.push(`/admin/events/${savedId}`)}
        />
      ) : null}
    </main>
  );
}
