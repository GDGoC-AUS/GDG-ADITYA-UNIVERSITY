'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  fetchMyRegistrations,
  fetchMyTeams,
  fetchTeamInvitations,
  respondToTeamInvitation
} from '@/lib/api';

export default function DashboardRegistrations() {
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const token =
    typeof window === 'undefined'
      ? ''
      : localStorage.getItem('sessionToken') || localStorage.getItem('token') || '';
  const load = useCallback(async () => {
    if (!token) {
      setError('Please sign in to view your registrations.');
      setLoading(false);
      return;
    }
    try {
      const [items, memberships, pending] = await Promise.all([
        fetchMyRegistrations(token),
        fetchMyTeams(token),
        fetchTeamInvitations(token)
      ]);
      setRegistrations(items);
      setTeams(memberships);
      setInvitations(pending);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token]);
  useEffect(() => {
    void load();
  }, [load]);
  async function respond(id: string, accept: boolean) {
    try {
      await respondToTeamInvitation(id, accept, token);
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    }
  }
  if (loading) return <main className="p-8">Loading your dashboard…</main>;
  return (
    <main className="mx-auto max-w-4xl space-y-8 p-8">
      <h1 className="text-3xl font-bold">Participant dashboard</h1>
      {error ? <p className="text-red-600">{error}</p> : null}
      <section>
        <h2 className="text-xl font-semibold">My registrations</h2>
        {registrations.length ? (
          <ul>
            {registrations.map((item) => (
              <li className="mt-2 rounded border p-3" key={item.id}>
                <strong>{item.event.title}</strong> — {item.status}
                <br />
                <small>{item.registrationNumber}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p>No registrations yet.</p>
        )}
      </section>
      <section>
        <h2 className="text-xl font-semibold">My teams</h2>
        {teams.length ? (
          <ul>
            {teams.map((membership) => (
              <li className="mt-2 rounded border p-3" key={membership.id}>
                <strong>{membership.team.name}</strong> — {membership.team.event.title} (
                {membership.team.members.length} members)
              </li>
            ))}
          </ul>
        ) : (
          <p>You have not joined a team.</p>
        )}
      </section>
      <section>
        <h2 className="text-xl font-semibold">Team invitations</h2>
        {invitations.length ? (
          <ul>
            {invitations.map((invitation) => (
              <li className="mt-2 rounded border p-3" key={invitation.id}>
                <strong>{invitation.team.name}</strong> for {invitation.team.event.title}
                <div className="mt-2 space-x-2">
                  <button
                    className="rounded bg-green-600 px-3 py-1 text-white"
                    onClick={() => void respond(invitation.id, true)}
                  >
                    Accept
                  </button>
                  <button
                    className="rounded bg-gray-600 px-3 py-1 text-white"
                    onClick={() => void respond(invitation.id, false)}
                  >
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p>No pending invitations.</p>
        )}
      </section>
    </main>
  );
}
