'use client';

import { use, useEffect, useState } from 'react';
import { fetchEventTeams, getSessionToken } from '@/lib/api';

type Team = { id: string; name: string; members?: { user?: { name: string; email: string } }[] };

export default function EventTeamsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [teams, setTeams] = useState<Team[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    void fetchEventTeams(id, getSessionToken())
      .then((data) => setTeams(data as Team[]))
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to load teams.'));
  }, [id]);
  if (error) return <main className="p-8 text-red-700">{error}</main>;
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-8">
      <h1 className="text-3xl font-bold">Teams</h1>
      {!teams.length ? (
        <p>No teams have been created.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {teams.map((team) => (
            <article className="rounded border p-4" key={team.id}>
              <h2 className="font-semibold">{team.name}</h2>
              <p>{team.members?.length || 0} members</p>
              <ul className="mt-2 text-sm">
                {team.members?.map((member) => (
                  <li key={member.user?.email}>
                    {member.user?.name} ({member.user?.email})
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
