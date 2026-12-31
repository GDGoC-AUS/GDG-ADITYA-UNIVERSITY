'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import AdminEventForm from '@/components/events/AdminEventForm';

export default function AdminNewEventPage() {
  const router = useRouter();
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Create event</h1>
          <p className="mt-1 text-sm text-[#6d706f]">
            Publish a new chapter event with registration and cover imagery.
          </p>
        </div>
        <Link
          href="/admin/events"
          className="inline-flex items-center gap-2 rounded border border-[#d7d8d2] bg-white px-4 py-2 text-sm font-semibold text-[#101114] hover:border-[#101114]"
        >
          <ArrowLeft size={15} /> Back to events
        </Link>
      </div>
      <AdminEventForm onSaved={(savedId) => router.push(`/admin/events/${savedId}`)} />
    </main>
  );
}
