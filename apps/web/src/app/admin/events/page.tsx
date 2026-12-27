'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react';
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass';
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  createConfirm
} from '@/components/liquid-glass/glass-dialog';
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger
} from '@/components/liquid-glass/glass-dropdown-menu';
import { toast } from '@/components/liquid-glass/glass-toast';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiRequest } from '@/lib/admin-api';

interface ManagedEvent {
  id: string;
  title: string;
  slug: string;
  eventType: string;
  mode: string;
  status: string;
  capacity: number | null;
  startDate: string | null;
  _count?: { registrations: number };
}

export default function AdminEventsPage() {
  const router = useRouter();
  const confirmArchive = useMemo(() => createConfirm(), []);
  const [targetEvent, setTargetEvent] = useState<ManagedEvent | null>(null);
  const [events, setEvents] = useState<ManagedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await apiRequest<ManagedEvent[]>('/events/management');
      setEvents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const changeStatus = async (id: string, status: string) => {
    setError(null);
    try {
      await apiRequest(`/events/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      toast.success('Event status updated', { description: status.replace(/_/g, ' ') });
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Status update failed';
      setError(msg);
      toast.error('Update failed', { description: msg });
    }
  };

  const archive = async (ev: ManagedEvent) => {
    setTargetEvent(ev);
    const agreed = await confirmArchive();
    if (!agreed) return;
    try {
      await apiRequest(`/events/${ev.id}`, { method: 'DELETE' });
      toast.info('Event archived', { description: ev.title });
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Archive failed';
      setError(msg);
      toast.error('Archive failed', { description: msg });
    }
  };

  return (
    <AdminShell
      title="Events"
      subtitle="Create, publish, cancel, and archive chapter events"
      actions={
        <GlassButton
          asChild
          size="md"
          material="tinted"
          icon={<Plus />}
          iconPosition="start"
          className="bg-[#1a73e8] text-white"
        >
          <Link href="/admin/events/new">Create Event</Link>
        </GlassButton>
      }
    >
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[#FCE8E6] border border-[#f5c2c0] dark:bg-[#3a1818] dark:border-[#6e2a2a] px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
        >
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-surface border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted text-xs text-muted uppercase">
              <tr>
                <th className="px-5 py-3 text-left font-semibold">Event</th>
                <th className="px-5 py-3 text-left font-semibold">Status</th>
                <th className="px-5 py-3 text-left font-semibold">Registrations</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-muted">
                    Loading events…
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-muted">
                    No events yet. Click &ldquo;Create Event&rdquo; to publish your first session.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{ev.title}</p>
                      <p className="text-xs text-muted">
                        {ev.eventType} · {ev.mode}
                        {ev.startDate
                          ? ` · ${new Date(ev.startDate).toLocaleDateString('en-IN')}`
                          : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-surface-muted text-ink border border-line">
                        {ev.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-muted">
                      {ev._count?.registrations ?? 0}
                      {ev.capacity ? ` / ${ev.capacity}` : ''}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex justify-end">
                        <GlassDropdownMenu>
                          <GlassButtonGroup
                            aria-label={`Actions for ${ev.title}`}
                            size="sm"
                            material="tinted"
                            className="bg-surface-muted text-ink border border-line"
                          >
                            <GlassButtonGroupItem
                              onClick={() => router.push(`/admin/events/${ev.id}/edit`)}
                            >
                              <Pencil /> Edit
                            </GlassButtonGroupItem>
                            <GlassDropdownMenuTrigger asChild>
                              <GlassButtonGroupItem aria-label={`More actions for ${ev.title}`}>
                                <Ellipsis />
                              </GlassButtonGroupItem>
                            </GlassDropdownMenuTrigger>
                          </GlassButtonGroup>
                          <GlassDropdownMenuContent
                            align="end"
                            className="bg-surface/95 dark:bg-surface-elevated/95 border border-line text-ink dark:text-white shadow-lg"
                          >
                            {ev.status === 'DRAFT' && (
                              <GlassDropdownMenuItem
                                onSelect={() => void changeStatus(ev.id, 'PUBLISHED')}
                              >
                                Publish Event
                              </GlassDropdownMenuItem>
                            )}
                            {ev.status === 'PUBLISHED' && (
                              <GlassDropdownMenuItem
                                onSelect={() => void changeStatus(ev.id, 'REGISTRATION_OPEN')}
                              >
                                Open Registration
                              </GlassDropdownMenuItem>
                            )}
                            {ev.status === 'REGISTRATION_OPEN' && (
                              <GlassDropdownMenuItem
                                onSelect={() => void changeStatus(ev.id, 'REGISTRATION_CLOSED')}
                              >
                                Close Registration
                              </GlassDropdownMenuItem>
                            )}
                            {ev.status !== 'COMPLETED' && ev.status !== 'CANCELLED' && (
                              <GlassDropdownMenuItem
                                onSelect={() => void changeStatus(ev.id, 'COMPLETED')}
                              >
                                Mark Completed
                              </GlassDropdownMenuItem>
                            )}
                            {ev.status !== 'CANCELLED' && ev.status !== 'COMPLETED' && (
                              <GlassDropdownMenuItem
                                onSelect={() => void changeStatus(ev.id, 'CANCELLED')}
                              >
                                Cancel Event
                              </GlassDropdownMenuItem>
                            )}
                            <GlassDropdownMenuSeparator />
                            <GlassDropdownMenuItem destructive onSelect={() => void archive(ev)}>
                              <Trash2 /> Archive Event
                            </GlassDropdownMenuItem>
                          </GlassDropdownMenuContent>
                        </GlassDropdownMenu>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <GlassDialog alert controller={confirmArchive.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Archive this event?</GlassDialogTitle>
          <GlassDialogDescription>
            {targetEvent
              ? `“${targetEvent.title}” will be removed from public event listings.`
              : 'This event will be removed from public listings.'}
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              Archive Event
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </AdminShell>
  );
}
