'use client';
import { use, useState, useEffect } from 'react';

export default function TeamsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [teams, setTeams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/teams/event/${id}`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem('sessionToken') || localStorage.getItem('token') || ''}`
      }
    })
      .then(async (r) => {
        if (!r.ok) throw new Error('Failed');
        setTeams(await r.json());
      })
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div>Loading...</div>;
  if (error) return <div>{error}</div>;
  return (
    <div>
      <h1>Teams for Event {id}</h1>
      {teams.length === 0 && <p>No teams yet.</p>}
      <ul>
        {teams.map((t: any) => (
          <li key={t.id}>
            {t.name} - {t.memberCount} members
          </li>
        ))}
      </ul>
    </div>
  );
}
