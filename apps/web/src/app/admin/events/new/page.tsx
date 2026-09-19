'use client';

import { useRouter } from 'next/navigation';
import AdminEventForm from '@/components/events/AdminEventForm';

export default function NewEventPage() {
  const router = useRouter();
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-8">
      <h1 className="text-3xl font-bold">Create event</h1>
      <AdminEventForm onSaved={(id) => router.push(`/admin/events/${id}`)} />
    </main>
  );
}
