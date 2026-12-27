import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Calendar, Clock, MapPin, Users } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { GuestRegistrationForm } from '@/components/public/GuestRegistrationForm';
import { getPublicEventBySlug } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

function formatDateTime(iso?: string | null): string {
  if (!iso) return 'TBA';
  return new Date(iso).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

export default async function EventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);

  if (!event) {
    notFound();
  }

  const registered = event._count?.registrations ?? 0;
  const hasCapacity = typeof event.capacity === 'number' && event.capacity > 0;
  const remaining = hasCapacity ? Math.max((event.capacity as number) - registered, 0) : null;
  const isFull = hasCapacity && remaining === 0;
  const now = new Date();
  const deadlinePassed = event.registrationCloseAt
    ? new Date(event.registrationCloseAt) < now
    : false;
  const notOpenedYet = event.registrationOpenAt ? new Date(event.registrationOpenAt) > now : false;
  const statusOpen = event.status === 'REGISTRATION_OPEN' || event.status === 'PUBLISHED';
  const isOpen = statusOpen && !deadlinePassed && !notOpenedYet;

  const closedReason =
    event.status === 'CANCELLED'
      ? 'This event has been cancelled'
      : event.status === 'COMPLETED'
        ? 'This event has concluded'
        : deadlinePassed
          ? 'Registration deadline has passed'
          : notOpenedYet
            ? `Registration opens ${formatDateTime(event.registrationOpenAt)}`
            : !statusOpen
              ? 'Registration is closed'
              : undefined;

  const venueDisplay =
    event.venueText ||
    [event.venue?.name, event.venue?.building, event.venue?.room].filter(Boolean).join(', ') ||
    (event.mode === 'ONLINE' ? 'Online Session' : 'Aditya University Campus');

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-12 lg:py-16">
        <div className="mb-8">
          <Link
            href="/events"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-surface text-ink border border-line hover:border-ink/40 text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All Events
          </Link>
        </div>

        {(event.bannerImage || event.coverImage) && (
          <div className="aspect-[21/9] w-full rounded-3xl overflow-hidden bg-surface-muted mb-10 border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={(event.bannerImage || event.coverImage) as string}
              alt={event.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Event Details */}
          <div className="lg:col-span-7 space-y-8">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="px-3 py-1 rounded-lg text-xs font-semibold bg-[#4285F4] text-white">
                  {event.category?.name || event.eventType}
                </span>
                <span className="px-3 py-1 rounded-lg text-xs font-mono font-semibold bg-surface border border-line text-ink">
                  {event.mode}
                </span>
                <span className="px-3 py-1 rounded-lg text-xs font-semibold bg-[#34A853] text-white">
                  Free Entry
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-bold tracking-[-0.03em] text-ink leading-[1.1]">
                {event.title}
              </h1>
              {event.shortDescription && (
                <p className="mt-4 text-lg text-muted leading-relaxed">{event.shortDescription}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-surface border border-line flex items-start gap-3.5">
                <Calendar className="w-5 h-5 text-[#4285F4] mt-0.5 shrink-0" />
                <div>
                  <p className="font-mono text-[11px] font-semibold text-muted uppercase tracking-wider">
                    Date &amp; Time
                  </p>
                  <p className="text-sm font-semibold text-ink mt-1">
                    {formatDateTime(event.startDate)}
                  </p>
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-surface border border-line flex items-start gap-3.5">
                <MapPin className="w-5 h-5 text-[#EA4335] mt-0.5 shrink-0" />
                <div>
                  <p className="font-mono text-[11px] font-semibold text-muted uppercase tracking-wider">
                    Venue
                  </p>
                  <p className="text-sm font-semibold text-ink mt-1">{venueDisplay}</p>
                </div>
              </div>
              {event.registrationCloseAt && (
                <div className="p-5 rounded-2xl bg-surface border border-line flex items-start gap-3.5">
                  <Clock className="w-5 h-5 text-[#D99B00] dark:text-[#FBBC04] mt-0.5 shrink-0" />
                  <div>
                    <p className="font-mono text-[11px] font-semibold text-muted uppercase tracking-wider">
                      Registration Deadline
                    </p>
                    <p className="text-sm font-semibold text-ink mt-1">
                      {formatDateTime(event.registrationCloseAt)}
                    </p>
                  </div>
                </div>
              )}
              <div className="p-5 rounded-2xl bg-surface border border-line flex items-start gap-3.5">
                <Users className="w-5 h-5 text-[#34A853] mt-0.5 shrink-0" />
                <div>
                  <p className="font-mono text-[11px] font-semibold text-muted uppercase tracking-wider">
                    Availability
                  </p>
                  <p className="text-sm font-semibold text-ink mt-1">
                    {remaining !== null
                      ? `${remaining} of ${event.capacity} seats remaining`
                      : 'Open capacity'}
                  </p>
                </div>
              </div>
            </div>

            {event.description && (
              <section className="rounded-3xl bg-surface border border-line p-7 sm:p-8">
                <h2 className="text-xl font-bold text-ink mb-3">About this event</h2>
                <div className="text-[15px] text-ink/90 leading-relaxed whitespace-pre-line">
                  {event.description}
                </div>
              </section>
            )}

            {event.eventSpeakers && event.eventSpeakers.length > 0 && (
              <section className="rounded-3xl bg-surface border border-line p-7 sm:p-8 space-y-4">
                <h2 className="text-xl font-bold text-ink">Speakers</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {event.eventSpeakers.map((es) => (
                    <div
                      key={es.id}
                      className="p-4 rounded-2xl bg-surface-muted border border-line"
                    >
                      <p className="font-bold text-ink">{es.speaker.name}</p>
                      {(es.speaker.designation || es.speaker.company) && (
                        <p className="text-xs text-muted mt-0.5">
                          {[es.speaker.designation, es.speaker.company].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {es.topic && (
                        <p className="text-xs font-medium text-[#4285F4] mt-2">{es.topic}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {event.schedules && event.schedules.length > 0 && (
              <section className="rounded-3xl bg-surface border border-line p-7 sm:p-8 space-y-4">
                <h2 className="text-xl font-bold text-ink">Schedule</h2>
                <div className="divide-y divide-line">
                  {event.schedules.map((slot) => (
                    <div
                      key={slot.id}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 py-3.5 first:pt-0 last:pb-0"
                    >
                      <span className="text-xs font-mono text-[#4285F4] font-semibold shrink-0 w-36 tabular-nums">
                        {new Date(slot.startTime).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                        {' – '}
                        {new Date(slot.endTime).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                      <div>
                        <p className="font-semibold text-sm text-ink">{slot.title}</p>
                        {slot.description && (
                          <p className="text-xs text-muted mt-0.5">{slot.description}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {event.galleries && event.galleries.some((g) => g.images.length > 0) && (
              <section className="rounded-3xl bg-surface border border-line p-7 sm:p-8 space-y-4">
                <h2 className="text-xl font-bold text-ink">Event Gallery</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {event.galleries
                    .flatMap((g) => g.images)
                    .map((img) => (
                      <div
                        key={img.id}
                        className="aspect-[4/3] rounded-2xl overflow-hidden bg-surface-muted border border-line"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.imageUrl}
                          alt={img.altText || event.title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    ))}
                </div>
              </section>
            )}
          </div>

          {/* Solid Sticky Registration Card */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <div className="rounded-3xl bg-surface border-2 border-line p-6 sm:p-8">
              <div className="h-1 w-16 bg-[#4285F4] rounded-full mb-5" aria-hidden="true" />
              <h2 className="text-xl font-bold text-ink mb-1">Register for this event</h2>
              <p className="text-sm text-muted mb-6">Reserve your free spot in under a minute.</p>
              <GuestRegistrationForm
                eventId={event.id}
                eventTitle={event.title}
                eventSlug={event.slug}
                isOpen={isOpen}
                isFull={Boolean(isFull)}
                waitlistEnabled={Boolean(event.waitlistEnabled)}
                closedReason={closedReason}
              />
            </div>
          </aside>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
