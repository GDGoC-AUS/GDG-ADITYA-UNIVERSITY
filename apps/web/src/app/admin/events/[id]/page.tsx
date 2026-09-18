'use client';
import { use, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [event, setEvent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const router = useRouter();

  useEffect(() => {
    fetch(`/api/events/${id}`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem('sessionToken') || localStorage.getItem('token') || ''}`
      }
    })
      .then(async (r) => {
        if (!r.ok) {
          if (r.status === 403) throw new Error('Unauthorized');
          throw new Error('Not found');
        }
        setEvent(await r.json());
      })
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div>Loading...</div>;
  if (error) return <div>{error}</div>;
  if (!event) return <div>Event not found</div>;

  return (
    <div>
      <h1>{event.title}</h1>
      <p>Status: {event.status}</p>
      <p>Mode: {event.mode}</p>
      <p>Capacity: {event.capacity}</p>
      <p>Registrations: {event._count?.registrations || 0}</p>
      <button onClick={() => router.push(`/admin/events/${event.id}/edit`)}>Edit</button>
      <button onClick={() => router.push(`/admin/events/${event.id}/registrations`)}>
        Registrations
      </button>
      <button onClick={() => router.push(`/admin/events/${event.id}/teams`)}>Teams</button>
    </div>
  );
}
