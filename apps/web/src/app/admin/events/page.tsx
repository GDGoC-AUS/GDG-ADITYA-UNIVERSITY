'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminEventsPage() {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    fetch('/api/events/management', {
      headers: {
        Authorization: `Bearer ${localStorage.getItem('sessionToken') || localStorage.getItem('token') || ''}`
      }
    })
      .then(async (r) => {
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) setError('Unauthorized');
          else setError('Failed to load events');
          setLoading(false);
          return;
        }
        const data = await r.json();
        setEvents(data);
        setLoading(false);
      })
      .catch(() => {
        setError('Failed to load events');
        setLoading(false);
      });
  }, []);

  if (loading) return <div>Loading...</div>;
  if (error) return <div>{error}</div>;
  if (!events.length)
    return (
      <div>
        No events found.{' '}
        <button onClick={() => router.push('/admin/events/new')}>Create Event</button>
      </div>
    );

  return (
    <div>
      <h1>Manage Events</h1>
      <button onClick={() => router.push('/admin/events/new')}>New Event</button>
      <table>
        <thead>
          <tr>
            <th>Title</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e: any) => (
            <tr key={e.id}>
              <td>{e.title}</td>
              <td>{e.status}</td>
              <td>
                <button onClick={() => router.push(`/admin/events/${e.id}`)}>View</button>
                <button onClick={() => router.push(`/admin/events/${e.id}/edit`)}>Edit</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
