'use client';

import { use, useEffect, useState } from 'react';
import { fetchManagementEvent, getSessionToken, updateEventStatus } from '@/lib/api';
import { useRouter } from 'next/navigation';

export default function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [event, setEvent] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void fetchManagementEvent(id, getSessionToken())
      .then(setEvent)
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to load event.'));
  }, [id]);
  async function toggleStatus() {
    if (!event) return;
    const status =
      event.status === 'REGISTRATION_OPEN' ? 'REGISTRATION_CLOSED' : 'REGISTRATION_OPEN';
    try {
      setEvent(await updateEventStatus(id, status, getSessionToken()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update status.');
    }
  }
  if (error) return <main className="p-8 text-red-700">{error}</main>;
  if (!event) return <main className="p-8">Loading event…</main>;
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <div className="flex justify-between">
        <h1 className="text-3xl font-bold">{String(event.title)}</h1>
        <button onClick={() => router.push(`/admin/events/${id}/edit`)}>Edit</button>
      </div>
      <dl className="grid gap-3 rounded border p-6 md:grid-cols-2">
        <div>
          <dt className="font-semibold">Status</dt>
          <dd>{String(event.status)}</dd>
        </div>
        <div>
          <dt className="font-semibold">Mode</dt>
          <dd>{String(event.mode)}</dd>
        </div>
        <div>
          <dt className="font-semibold">Type</dt>
          <dd>{String(event.eventType)}</dd>
        </div>
        <div>
          <dt className="font-semibold">Capacity</dt>
          <dd>{String(event.capacity ?? 'Unlimited')}</dd>
        </div>
        <div className="md:col-span-2">
          <dt className="font-semibold">Description</dt>
          <dd className="whitespace-pre-wrap">{String(event.description || '')}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-3">
        <button className="rounded border px-3 py-2" onClick={() => void toggleStatus()}>
          {event.status === 'REGISTRATION_OPEN' ? 'Close registration' : 'Open registration'}
        </button>
        <button
          className="rounded border px-3 py-2"
          onClick={() => router.push(`/admin/events/${id}/registrations`)}
        >
          Registrations
        </button>
        <button
          className="rounded border px-3 py-2"
          onClick={() => router.push(`/admin/events/${id}/teams`)}
        >
          Teams
        </button>
        <button
          className="rounded border px-3 py-2 bg-blue-600/20 border-blue-500/40 text-blue-400 hover:bg-blue-600/30"
          onClick={() => router.push(`/admin/events/${id}/payments`)}
        >
          Payments
        </button>
      </div>
    </main>
  );
}
