'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass';
import { AdminShell } from '@/components/admin/AdminShell';
import { EventEditorForm, type EventEditorInitial } from '@/components/admin/EventEditorForm';
import { apiRequest } from '@/lib/admin-api';

export default function AdminEditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [event, setEvent] = useState<EventEditorInitial | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<EventEditorInitial>(`/events/${id}`)
      .then(setEvent)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load event'));
  }, [id]);

  return (
    <AdminShell
      title={event?.title ? `Edit: ${event.title}` : 'Edit Event'}
      subtitle="Update details, replace poster/banner, or manage gallery images"
      actions={
        <GlassButton
          asChild
          size="md"
          material="tinted"
          icon={<ArrowLeft />}
          iconPosition="start"
          className="bg-surface text-ink dark:bg-surface-elevated border border-line"
        >
          <Link href="/admin/events">Events</Link>
        </GlassButton>
      }
    >
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FCE8E6] border border-[#f5c2c0] dark:bg-[#3a1818] dark:border-[#6e2a2a] px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
        >
          {error}
        </div>
      )}
      {!event && !error && <div className="text-sm text-muted">Loading event…</div>}
      {event && <EventEditorForm initial={event} />}
    </AdminShell>
  );
}
