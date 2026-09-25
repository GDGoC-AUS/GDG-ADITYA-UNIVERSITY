'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  cancelRegistration,
  createTeam,
  fetchMyRegistrations,
  fetchMyTeams,
  fetchTeamInvitations,
  getSessionToken,
  inviteTeamMember,
  leaveTeam,
  removeTeamMember,
  respondToTeamInvitation,
  createPaymentOrder,
  verifyPayment,
  fetchRegistrationTicket
} from '@/lib/api';

type Registration = {
  id: string;
  registrationNumber: string;
  status: 'PENDING' | 'CONFIRMED' | 'WAITLISTED' | 'CANCELLED' | 'REJECTED';
  createdAt: string;
  event?: {
    id: string;
    title: string;
    slug: string;
    mode: string;
    eventType: string;
    fee?: string | number | null;
    currency?: string;
    minTeamSize?: number | null;
    maxTeamSize?: number | null;
  };
  team?: {
    id: string;
    name: string;
    members?: { role: string; user?: { id: string; name: string; email: string } }[];
  } | null;
  payments?: {
    id: string;
    status: string;
    amount: number | string;
    currency: string;
    paidAt?: string | null;
  }[];
  tickets?: {
    id: string;
    ticketNumber: string;
    qrToken: string;
    status: string;
    issuedAt: string;
  }[];
};

type TeamMember = {
  id: string;
  role: 'LEADER' | 'MEMBER';
  user: {
    id: string;
    name: string;
    email: string;
  };
};

type TeamMembership = {
  id: string;
  role: 'LEADER' | 'MEMBER';
  team: {
    id: string;
    name: string;
    description?: string | null;
    event: {
      id: string;
      title: string;
      slug: string;
    };
    members?: TeamMember[];
  };
};

type Invitation = {
  id: string;
  message?: string | null;
  expiresAt?: string | null;
  sender: {
    id: string;
    name: string;
    email: string;
  };
  team: {
    id: string;
    name: string;
    event: {
      id: string;
      title: string;
      slug: string;
    };
  };
};

export default function DashboardRegistrations() {
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [teams, setTeams] = useState<TeamMembership[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);

  const [teamName, setTeamName] = useState('');
  const [teamDescription, setTeamDescription] = useState('');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [inviteEmails, setInviteEmails] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Phase 7: Ticket and Payment states
  const [selectedTicket, setSelectedTicket] = useState<any | null>(null);
  const [ticketLoading, setTicketLoading] = useState(false);
  const [payingRegId, setPayingRegId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = getSessionToken();
    if (!token) {
      setError('Please sign in to view your dashboard.');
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
      setError(cause instanceof Error ? cause.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRespond(id: string, accept: boolean) {
    setActionLoading(`invite-${id}`);
    setError('');
    setSuccess('');
    try {
      await respondToTeamInvitation(id, accept, getSessionToken());
      setSuccess(accept ? 'Joined team successfully!' : 'Invitation declined.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to respond to invitation.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCancelRegistration(id: string) {
    if (!window.confirm('Are you sure you want to cancel this registration?')) return;
    setActionLoading(`cancel-${id}`);
    setError('');
    setSuccess('');
    try {
      await cancelRegistration(id, getSessionToken());
      setSuccess('Registration cancelled successfully.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to cancel registration.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedEventId || !teamName.trim()) {
      setError('Please select an event and provide a team name.');
      return;
    }
    setActionLoading('create-team');
    setError('');
    setSuccess('');
    try {
      await createTeam(
        {
          eventId: selectedEventId,
          name: teamName.trim(),
          description: teamDescription.trim() || undefined
        },
        getSessionToken()
      );
      setSuccess(`Team "${teamName.trim()}" created successfully!`);
      setTeamName('');
      setTeamDescription('');
      setSelectedEventId('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create team.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleInviteMember(teamId: string) {
    const email = inviteEmails[teamId]?.trim();
    if (!email) return;
    setActionLoading(`invite-send-${teamId}`);
    setError('');
    setSuccess('');
    try {
      await inviteTeamMember({ teamId, email }, getSessionToken());
      setSuccess(`Invitation sent to ${email}!`);
      setInviteEmails((current) => ({ ...current, [teamId]: '' }));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to send invitation.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleLeaveTeam(teamId: string, teamNameStr: string) {
    if (!window.confirm(`Are you sure you want to leave ${teamNameStr}?`)) return;
    setActionLoading(`leave-${teamId}`);
    setError('');
    setSuccess('');
    try {
      await leaveTeam(teamId, getSessionToken());
      setSuccess(`Left ${teamNameStr}.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to leave team.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleRemoveMember(teamId: string, memberUserId: string, memberName: string) {
    if (!window.confirm(`Remove ${memberName} from the team?`)) return;
    setActionLoading(`remove-member-${memberUserId}`);
    setError('');
    setSuccess('');
    try {
      await removeTeamMember(teamId, memberUserId, getSessionToken());
      setSuccess(`Removed ${memberName} from team.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to remove member.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleViewTicket(regId: string) {
    setTicketLoading(true);
    setError('');
    try {
      const ticket = await fetchRegistrationTicket(regId, getSessionToken());
      setSelectedTicket(ticket);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load ticket.');
    } finally {
      setTicketLoading(false);
    }
  }

  async function handlePayRegistration(regId: string) {
    setPayingRegId(regId);
    setError('');
    setSuccess('');
    try {
      const token = getSessionToken();
      const order = (await createPaymentOrder(regId, token)) as { orderId: string };
      const verifyRes = (await verifyPayment(order.orderId, token)) as {
        success: boolean;
        ticket?: any;
        reason?: string;
      };
      if (verifyRes.success) {
        setSuccess('Payment successful! Your ticket has been confirmed.');
        await load();
        if (verifyRes.ticket) {
          setSelectedTicket(verifyRes.ticket);
        }
      } else {
        setError(verifyRes.reason || 'Payment verification failed');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Payment initiation failed.');
    } finally {
      setPayingRegId(null);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl p-8 text-center text-gray-400">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
        <p className="mt-4">Loading your participant dashboard…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-8 p-6 md:p-8">
      <div>
        <h1 className="text-3xl font-bold text-white">Participant Dashboard</h1>
        <p className="mt-1 text-sm text-gray-400">
          Manage your event registrations, teams, and pending invitations.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-400">
          {success}
        </div>
      ) : null}

      {/* SECTION 1: Pending Invitations */}
      {invitations.length > 0 ? (
        <section className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-white">
              Team Invitations ({invitations.length})
            </h2>
            <span className="inline-flex items-center rounded-full bg-blue-500/20 px-2.5 py-0.5 text-xs font-medium text-blue-400">
              Action Needed
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col justify-between rounded-lg border border-gray-800 bg-[#151b2e] p-4"
              >
                <div>
                  <h3 className="font-bold text-white">{inv.team.name}</h3>
                  <p className="text-sm text-gray-400">Event: {inv.team.event.title}</p>
                  <p className="text-xs text-gray-500 mt-1">Invited by {inv.sender.name}</p>
                  {inv.message ? (
                    <p className="mt-2 text-xs italic text-gray-300">"{inv.message}"</p>
                  ) : null}
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    disabled={actionLoading === `invite-${inv.id}`}
                    onClick={() => void handleRespond(inv.id, true)}
                    className="flex-1 rounded bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-500 disabled:opacity-50"
                  >
                    {actionLoading === `invite-${inv.id}` ? 'Processing…' : 'Accept'}
                  </button>
                  <button
                    disabled={actionLoading === `invite-${inv.id}`}
                    onClick={() => void handleRespond(inv.id, false)}
                    className="flex-1 rounded bg-gray-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-600 disabled:opacity-50"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* SECTION 2: My Registrations */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-white">My Registrations</h2>
          <Link
            href="/events"
            className="text-xs font-medium text-blue-400 hover:text-blue-300 hover:underline"
          >
            Browse all events →
          </Link>
        </div>

        {registrations.length ? (
          <div className="grid gap-4">
            {registrations.map((item) => {
              const statusColors = {
                CONFIRMED: 'bg-green-500/10 text-green-400 border-green-500/30',
                PENDING: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30',
                WAITLISTED: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
                CANCELLED: 'bg-red-500/10 text-red-400 border-red-500/30',
                REJECTED: 'bg-gray-500/10 text-gray-400 border-gray-500/30'
              };
              const badgeStyle =
                statusColors[item.status] || 'bg-gray-500/10 text-gray-400 border-gray-500/30';

              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-gray-800 bg-[#151b2e] p-5 md:flex-row md:items-center gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/events/${item.event?.slug || '#'}`}
                        className="text-lg font-bold text-white hover:text-blue-400"
                      >
                        {item.event?.title || 'Event'}
                      </Link>
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${badgeStyle}`}
                      >
                        {item.status}
                      </span>
                      {item.event?.fee && Number(item.event.fee) > 0 ? (
                        <span className="inline-flex items-center rounded-md border border-gray-700 bg-gray-800/80 px-2 py-0.5 text-xs text-gray-300">
                          Fee: ₹{item.event.fee}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
                      <span>Reg #: {item.registrationNumber}</span>
                      <span>Mode: {item.event?.mode}</span>
                      <span>
                        Date:{' '}
                        {new Date(item.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric'
                        })}
                      </span>
                      {item.team ? (
                        <span className="font-semibold text-blue-400">Team: {item.team.name}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {item.status === 'CONFIRMED' ? (
                      <button
                        type="button"
                        disabled={ticketLoading}
                        onClick={() => void handleViewTicket(item.id)}
                        className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                      >
                        {ticketLoading ? 'Loading…' : '🎟️ View Ticket'}
                      </button>
                    ) : null}

                    {item.status === 'PENDING' && item.event?.fee && Number(item.event.fee) > 0 ? (
                      <button
                        type="button"
                        disabled={payingRegId === item.id}
                        onClick={() => void handlePayRegistration(item.id)}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition-colors disabled:opacity-50"
                      >
                        {payingRegId === item.id ? 'Processing…' : `Pay ₹${item.event.fee}`}
                      </button>
                    ) : null}

                    {item.event?.slug ? (
                      <Link
                        href={`/events/${item.event.slug}`}
                        className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-200 hover:bg-gray-700"
                      >
                        View Event
                      </Link>
                    ) : null}

                    {item.status !== 'CANCELLED' ? (
                      <button
                        disabled={actionLoading === `cancel-${item.id}`}
                        onClick={() => void handleCancelRegistration(item.id)}
                        className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/20 disabled:opacity-50"
                      >
                        {actionLoading === `cancel-${item.id}` ? 'Cancelling…' : 'Cancel'}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-gray-800 p-8 text-center text-gray-400">
            <p>You have not registered for any events yet.</p>
            <Link
              href="/events"
              className="mt-3 inline-block rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500"
            >
              Explore Events
            </Link>
          </div>
        )}
      </section>

      {/* SECTION 3: Create Team */}
      <section className="rounded-xl border border-gray-800 bg-[#151b2e] p-6 space-y-4">
        <h2 className="text-xl font-semibold text-white">Create a Team</h2>
        <form onSubmit={handleCreateTeam} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-gray-300">Select Event *</label>
              <select
                required
                className="w-full rounded-lg border border-gray-700 bg-gray-900 p-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
              >
                <option value="">Choose a team event…</option>
                {registrations.map((r) =>
                  r.event ? (
                    <option key={r.event.id} value={r.event.id}>
                      {r.event.title}
                    </option>
                  ) : null
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-gray-300">Team Name *</label>
              <input
                required
                className="w-full rounded-lg border border-gray-700 bg-gray-900 p-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. Code Ninjas"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-300">Description (Optional)</label>
            <input
              className="w-full rounded-lg border border-gray-700 bg-gray-900 p-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Short bio or project idea"
              value={teamDescription}
              onChange={(e) => setTeamDescription(e.target.value)}
            />
          </div>
          <button
            disabled={actionLoading === 'create-team'}
            type="submit"
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {actionLoading === 'create-team' ? 'Creating Team…' : 'Create Team'}
          </button>
        </form>
      </section>

      {/* SECTION 4: My Teams */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-white">My Teams</h2>
        {teams.length ? (
          <div className="grid gap-6">
            {teams.map((membership) => {
              const team = membership.team;
              const isLeader = membership.role === 'LEADER';
              const inviteEmail = inviteEmails[team.id] || '';

              return (
                <div
                  key={membership.id}
                  className="rounded-xl border border-gray-800 bg-[#151b2e] p-6 space-y-4"
                >
                  <div className="flex flex-col justify-between md:flex-row md:items-center gap-2">
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="text-lg font-bold text-white">{team.name}</h3>
                        <span className="rounded bg-blue-500/20 px-2 py-0.5 text-xs font-semibold text-blue-400">
                          {membership.role}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-1">Event: {team.event.title}</p>
                      {team.description ? (
                        <p className="text-xs italic text-gray-400 mt-1">{team.description}</p>
                      ) : null}
                    </div>

                    <button
                      disabled={actionLoading === `leave-${team.id}`}
                      onClick={() => void handleLeaveTeam(team.id, team.name)}
                      className="self-start rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/20 disabled:opacity-50"
                    >
                      {actionLoading === `leave-${team.id}` ? 'Leaving…' : 'Leave Team'}
                    </button>
                  </div>

                  {/* Team Members List */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Members ({team.members?.length || 0})
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {team.members?.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between rounded-lg border border-gray-800 bg-gray-900/60 p-3"
                        >
                          <div>
                            <p className="text-xs font-medium text-white">{m.user.name}</p>
                            <p className="text-[11px] text-gray-400">{m.user.email}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                                m.role === 'LEADER'
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : 'bg-gray-800 text-gray-400'
                              }`}
                            >
                              {m.role}
                            </span>
                            {isLeader && m.role !== 'LEADER' ? (
                              <button
                                disabled={actionLoading === `remove-member-${m.user.id}`}
                                onClick={() =>
                                  void handleRemoveMember(team.id, m.user.id, m.user.name)
                                }
                                className="text-[11px] text-red-400 hover:underline disabled:opacity-50"
                              >
                                Remove
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Invite Member Input (Leader Only) */}
                  {isLeader ? (
                    <div className="pt-2 border-t border-gray-800">
                      <label className="mb-1 block text-xs text-gray-300">
                        Invite Member by Email
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="email"
                          placeholder="participant@email.com"
                          className="flex-1 rounded-lg border border-gray-700 bg-gray-900 p-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          value={inviteEmail}
                          onChange={(e) =>
                            setInviteEmails((current) => ({
                              ...current,
                              [team.id]: e.target.value
                            }))
                          }
                        />
                        <button
                          disabled={
                            !inviteEmail.trim() || actionLoading === `invite-send-${team.id}`
                          }
                          onClick={() => void handleInviteMember(team.id)}
                          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 disabled:opacity-50"
                        >
                          {actionLoading === `invite-send-${team.id}` ? 'Sending…' : 'Send Invite'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-gray-400">You are not a member of any teams yet.</p>
        )}
      </section>

      {/* PHASE 7: TICKET MODAL */}
      {selectedTicket ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setSelectedTicket(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-blue-500/40 bg-[#0d1322] p-6 shadow-2xl space-y-6 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-800 pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">
                  Official Event Ticket
                </span>
                <h3 className="text-xl font-bold">
                  {selectedTicket.registration?.event?.title || 'GDG Event'}
                </h3>
                <p className="text-xs text-gray-400">
                  Mode: {selectedTicket.registration?.event?.mode || 'OFFLINE'}
                </p>
              </div>
              <button
                onClick={() => setSelectedTicket(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-800 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-gray-800 bg-gray-900/60 p-4 space-y-3">
              <div className="flex h-44 w-44 flex-col items-center justify-center rounded-lg bg-white p-2 shadow-inner">
                <svg
                  className="h-full w-full"
                  viewBox="0 0 100 100"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <rect x="5" y="5" width="25" height="25" fill="black" />
                  <rect x="8" y="8" width="19" height="19" fill="white" />
                  <rect x="12" y="12" width="11" height="11" fill="black" />

                  <rect x="70" y="5" width="25" height="25" fill="black" />
                  <rect x="73" y="8" width="19" height="19" fill="white" />
                  <rect x="77" y="12" width="11" height="11" fill="black" />

                  <rect x="5" y="70" width="25" height="25" fill="black" />
                  <rect x="8" y="73" width="19" height="19" fill="white" />
                  <rect x="12" y="77" width="11" height="11" fill="black" />

                  <rect x="35" y="10" width="5" height="15" fill="black" />
                  <rect x="45" y="5" width="10" height="8" fill="black" />
                  <rect x="60" y="15" width="5" height="15" fill="black" />
                  <rect x="35" y="35" width="30" height="30" fill="black" />
                  <rect x="40" y="40" width="20" height="20" fill="white" />
                  <rect x="45" y="45" width="10" height="10" fill="black" />
                  <rect x="10" y="40" width="15" height="5" fill="black" />
                  <rect x="15" y="55" width="10" height="8" fill="black" />
                  <rect x="75" y="40" width="15" height="5" fill="black" />
                  <rect x="80" y="50" width="10" height="10" fill="black" />
                  <rect x="35" y="75" width="15" height="15" fill="black" />
                  <rect x="55" y="70" width="10" height="8" fill="black" />
                  <rect x="70" y="75" width="20" height="10" fill="black" />
                </svg>
              </div>
              <p className="font-mono text-xs text-gray-400 text-center break-all">
                Token:{' '}
                {selectedTicket.qrToken ? `${selectedTicket.qrToken.slice(0, 20)}…` : 'ACTIVE'}
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-gray-800 bg-gray-900/30 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-400">Ticket Number:</span>
                <span className="font-mono font-bold text-white">
                  {selectedTicket.ticketNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Status:</span>
                <span className="font-semibold text-emerald-400">{selectedTicket.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Registration Number:</span>
                <span className="font-medium text-white">
                  {selectedTicket.registration?.registrationNumber || '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Issued At:</span>
                <span className="text-gray-300">
                  {selectedTicket.issuedAt
                    ? new Date(selectedTicket.issuedAt).toLocaleString()
                    : 'Confirmed'}
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500"
              >
                Print / Save Ticket
              </button>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-xs font-medium text-gray-300 hover:bg-gray-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
