'use client';
import { use, useState, useEffect } from 'react';

export default function RegistrationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/registrations/event/${id}`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem('sessionToken') || localStorage.getItem('token') || ''}`
      }
    })
      .then(async (r) => {
        if (!r.ok) {
          if (r.status === 403) throw new Error('Unauthorized');
          throw new Error('Failed');
        }
        setItems(await r.json());
      })
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div>Loading...</div>;
  if (error) return <div>{error}</div>;
  return (
    <div>
      <h1>Registrations for Event {id}</h1>
      {items.length === 0 && <p>No registrations yet.</p>}
      <table>
        <thead>
          <tr>
            <th>Participant</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td>{i.participant?.name || i.participantId || '-'}</td>
              <td>{i.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
