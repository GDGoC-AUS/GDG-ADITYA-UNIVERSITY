'use client';

import { use, useEffect, useState } from 'react';
import { fetchManagementEvent, getSessionToken } from '@/lib/api';
import { useRouter } from 'next/navigation';
import AdminEventForm from '@/components/events/AdminEventForm';
import RegistrationFormBuilder from '@/components/events/RegistrationFormBuilder';

export default function EventEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [event, setEvent] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void fetchManagementEvent(id, getSessionToken())
      .then(setEvent)
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to load event.'));
  }, [id]);
  if (error) return <main className="p-8 text-red-700">{error}</main>;
  if (!event) return <main className="p-8">Loading event…</main>;
  return (
    <main className="mx-auto max-w-6xl space-y-8 p-8">
      <h1 className="text-3xl font-bold">Edit {String(event.title)}</h1>
      <AdminEventForm event={event} onSaved={() => router.push(`/admin/events/${id}`)} />
      <RegistrationFormBuilder eventId={id} />
    </main>
  );
}
