'use client';

import { lifecycleActions, registrationTransition } from '@/lib/event-status';

import { useEffect, useState } from 'react';
import {
  archiveEvent,
  fetchManagementEvents,
  getSessionToken,
  updateEventStatus,
  ApiEvent
} from '@/lib/api';
import { useRouter } from 'next/navigation';
import { CountUpStat, HeroBlurText } from '@/components/editorial/PageTypography';

export default function AdminEventsPage() {
  const router = useRouter();
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState('');

  async function load() {
    setState('loading');
    try {
      setEvents(await fetchManagementEvents(getSessionToken()));
      setState('ready');
    } catch {
      setState('error');
    }
  }
  useEffect(() => {
    void load();
  }, []);

  async function changeStatus(event: ApiEvent, status: string) {
    if (
      registrationTransition(event.status) !== status &&
      !lifecycleActions(event.status).some((action) => action.status === status)
    )
      return;
    if (!window.confirm(`Change “${event.title}” to ${status.replaceAll('_', ' ')}?`)) return;
    try {
      await updateEventStatus(event.id, status, getSessionToken());
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Unable to update event.');
    }
  }

  async function archive(id: string) {
    if (!window.confirm('Archive this event?')) return;
    try {
      await archiveEvent(id, getSessionToken());
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Unable to archive event.');
    }
  }

  if (state === 'loading') return <main className="p-8">Loading events…</main>;
  if (state === 'error')
    return (
      <main className="p-8">
        <p>Unable to load events.</p>
        <button onClick={() => void load()}>Retry</button>
      </main>
    );
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            <HeroBlurText text="Manage events" delay={45} />
          </h1>
          <p className="mt-1 text-sm text-[#6d706f]">
            <CountUpStat to={events.length} className="font-semibold text-[#101114]" /> total events
          </p>
        </div>
        <button
          className="rounded bg-blue-600 px-4 py-2 text-white"
          onClick={() => router.push('/admin/events/new')}
        >
          New event
        </button>
      </div>
      {message ? <p className="rounded bg-red-50 p-3 text-red-700">{message}</p> : null}
      {!events.length ? (
        <p>No events found.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                <th className="border p-2">Title</th>
                <th className="border p-2">Type</th>
                <th className="border p-2">Status</th>
                <th className="border p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td className="border p-2">{event.title}</td>
                  <td className="border p-2">{event.eventType}</td>
                  <td className="border p-2">{event.status}</td>
                  <td className="space-x-2 border p-2">
                    <button onClick={() => router.push(`/admin/events/${event.id}`)}>View</button>
                    <button onClick={() => router.push(`/admin/events/${event.id}/edit`)}>
                      Edit
                    </button>
                    {registrationTransition(event.status) && (
                      <button
                        onClick={() =>
                          void changeStatus(event, registrationTransition(event.status)!)
                        }
                      >
                        {event.status === 'REGISTRATION_OPEN'
                          ? 'Close registration'
                          : 'Open registration'}
                      </button>
                    )}
                    {lifecycleActions(event.status).map((action) => (
                      <button
                        key={action.status}
                        onClick={() => void changeStatus(event, action.status)}
                      >
                        {action.label}
                      </button>
                    ))}
                    <button className="text-red-700" onClick={() => void archive(event.id)}>
                      Archive
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
