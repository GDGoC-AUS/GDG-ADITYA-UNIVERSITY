'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  cancelRegistration,
  createTeam,
  fetchMyRegistrations,
  fetchMyTeams,
  fetchTeamInvitations,
  getSessionToken,
  inviteTeamMember,
  respondToTeamInvitation
} from '@/lib/api';

type Registration = {
  id: string;
  registrationNumber: string;
  status: string;
  createdAt: string;
  event?: { title: string; mode: string; slug: string };
  team?: { id: string; name: string; members?: { user?: { name: string } }[] } | null;
};
type TeamMembership = {
  id: string;
  team: { id: string; name: string; event: { title: string }; members?: unknown[] };
};
type Invitation = { id: string; team: { name: string; event: { title: string } } };

export default function DashboardRegistrations() {
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [teams, setTeams] = useState<TeamMembership[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [teamName, setTeamName] = useState('');
  const [teamEventId, setTeamEventId] = useState('');
  const [inviteEmails, setInviteEmails] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const token = getSessionToken();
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
      setRegistrations(items as Registration[]);
      setTeams(memberships as TeamMembership[]);
      setInvitations(pending as Invitation[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function respond(id: string, accept: boolean) {
    try {
      await respondToTeamInvitation(id, accept, getSessionToken());
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to respond.');
    }
  }
  async function cancel(id: string) {
    if (!window.confirm('Cancel this registration?')) return;
    try {
      await cancelRegistration(id, getSessionToken());
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to cancel registration.');
    }
  }
  async function create() {
    if (!teamEventId || !teamName.trim()) return;
    try {
      await createTeam({ eventId: teamEventId, name: teamName.trim() }, getSessionToken());
      setTeamName('');
      setTeamEventId('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create team.');
    }
  }
  async function invite(teamId: string) {
    const email = inviteEmails[teamId]?.trim();
    if (!email) return;
    try {
      await inviteTeamMember({ teamId, email }, getSessionToken());
      setInviteEmails((current) => ({ ...current, [teamId]: '' }));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to send invitation.');
    }
  }

  if (loading) return <main className="p-8">Loading your dashboard…</main>;
  return (
    <main className="mx-auto max-w-5xl space-y-8 p-8">
      <h1 className="text-3xl font-bold">Participant dashboard</h1>
      {error ? <p className="rounded bg-red-50 p-3 text-red-700">{error}</p> : null}
      <section>
        <h2 className="text-xl font-semibold">My registrations</h2>
        {registrations.length ? (
          <ul>
            {registrations.map((item) => (
              <li className="mt-2 rounded border p-3" key={item.id}>
                <strong>{item.event?.title || 'Event'}</strong> — {item.status}
                <br />
                <small>
                  {item.registrationNumber} · {new Date(item.createdAt).toLocaleString()}
                </small>
                {item.team ? <p>Team: {item.team.name}</p> : null}
                {item.status !== 'CANCELLED' ? (
                  <button className="mt-2 text-red-700" onClick={() => void cancel(item.id)}>
                    Cancel registration
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p>No registrations yet.</p>
        )}
      </section>
      <section>
        <h2 className="text-xl font-semibold">Create a team</h2>
        <div className="flex flex-wrap gap-2">
          <input
            className="rounded border p-2"
            placeholder="Event ID"
            value={teamEventId}
            onChange={(e) => setTeamEventId(e.target.value)}
          />
          <input
            className="rounded border p-2"
            placeholder="Team name"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
          />
          <button
            className="rounded bg-blue-600 px-3 py-2 text-white"
            onClick={() => void create()}
          >
            Create team
          </button>
        </div>
      </section>
      <section>
        <h2 className="text-xl font-semibold">My teams</h2>
        {teams.length ? (
          <ul>
            {teams.map((membership) => (
              <li className="mt-2 rounded border p-3" key={membership.id}>
                <strong>{membership.team.name}</strong> — {membership.team.event.title} (
                {membership.team.members?.length || 0} members)
                <div className="mt-2 flex flex-wrap gap-2">
                  <input
                    className="rounded border p-2"
                    type="email"
                    placeholder="Participant email"
                    value={inviteEmails[membership.team.id] || ''}
                    onChange={(e) =>
                      setInviteEmails((current) => ({
                        ...current,
                        [membership.team.id]: e.target.value
                      }))
                    }
                  />
                  <button
                    className="rounded bg-blue-600 px-3 py-2 text-white"
                    onClick={() => void invite(membership.team.id)}
                  >
                    Invite
                  </button>
                </div>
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
