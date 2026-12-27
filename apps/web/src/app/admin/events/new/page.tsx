'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass';
import { AdminShell } from '@/components/admin/AdminShell';
import { EventEditorForm } from '@/components/admin/EventEditorForm';

export default function AdminNewEventPage() {
  return (
    <AdminShell
      title="Create Event"
      subtitle="Upload poster, banner, and gallery photos directly to Supabase Storage"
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
      <EventEditorForm />
    </AdminShell>
  );
}
