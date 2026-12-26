import React from 'react';
import Link from 'next/link';
import { Calendar, MapPin, ArrowRight } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { EventsFilterBar } from '@/components/public/EventsFilterBar';
import { getPublicEvents } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

function formatDate(iso?: string | null): string {
  if (!iso) return 'Date TBA';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

export default async function EventsPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string; type?: string; view?: string }>;
}) {
  const params = await searchParams;
  const search = params.q || '';
  const type = params.type || '';
  const view: 'upcoming' | 'past' = params.view === 'past' ? 'past' : 'upcoming';

  const events = await getPublicEvents({
    search: search || undefined,
    eventType: type || undefined,
    status: view === 'past' ? 'COMPLETED' : undefined,
    limit: 50
  });

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[1200px] mx-auto px-6 sm:px-8 py-14 lg:py-16 space-y-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#EA4335] dark:text-[#F28B82] mb-2">
            Events & Workshops
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink">
            Discover campus events
          </h1>
          <p className="mt-2.5 text-muted">
            Free workshops, speaker sessions, study jams, and hackathons hosted by GDG on Campus
            Aditya University.
          </p>
        </div>

        <EventsFilterBar view={view} activeType={type} searchQuery={search} />

        {/* Events Grid */}
        {events.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event) => {
              const registered = event._count?.registrations ?? 0;
              const remaining =
                event.capacity && event.capacity > 0
                  ? Math.max(event.capacity - registered, 0)
                  : null;
              const availabilityText =
                view === 'past'
                  ? 'Completed'
                  : remaining !== null
                    ? remaining > 0
                      ? `${remaining} spots left`
                      : event.waitlistEnabled
                        ? 'Waitlist open'
                        : 'Full'
                    : 'Open entry';

              return (
                <Link
                  key={event.id}
                  href={`/events/${event.slug}`}
                  className="group flex flex-col rounded-2xl bg-surface border border-line overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none hover:border-line-strong hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 transition-all"
                >
                  {/* 16:10 consistent thumbnail container */}
                  <div className="aspect-[16/10] w-full bg-surface-muted relative overflow-hidden">
                    {event.coverImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={event.coverImage}
                        alt={event.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#E8F0FE] via-surface-muted to-[#E6F4EA] dark:from-[#162033] dark:via-[#141824] dark:to-[#13261d] px-4 text-center">
                        <div className="flex items-center gap-1.5" aria-hidden="true">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
                          <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335]" />
                          <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC04]" />
                          <span className="w-2.5 h-2.5 rounded-full bg-[#34A853]" />
                        </div>
                        <span className="text-xs font-medium text-muted">
                          GDG on Campus · Aditya University
                        </span>
                      </div>
                    )}

                    {/* Clean non-clipping category + mode badges */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                      <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-surface/95 text-ink border border-line/60 shadow-xs truncate">
                        {event.category?.name || event.eventType}
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-surface/90 text-muted border border-line/60 shadow-xs shrink-0">
                        {event.mode}
                      </span>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-5 sm:p-6 flex flex-col flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted mb-2">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        {formatDate(event.startDate || event.registrationOpenAt)}
                      </span>
                      {(event.venueText || event.venue?.name) && (
                        <span className="inline-flex items-center gap-1 min-w-0 max-w-[180px]">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{event.venueText || event.venue?.name}</span>
                        </span>
                      )}
                    </div>

                    <h2 className="text-lg font-bold text-ink group-hover:text-[#4285F4] dark:group-hover:text-[#8AB4F8] transition-colors line-clamp-2">
                      {event.title}
                    </h2>

                    <p className="mt-2 text-sm text-muted line-clamp-2 flex-1">
                      {event.shortDescription || 'Open campus developer event.'}
                    </p>

                    <div className="mt-5 pt-4 border-t border-line flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-[#137333] dark:text-[#81C995]">
                        Free · {availabilityText}
                      </span>
                      <span className="font-semibold text-[#1967d2] dark:text-[#8AB4F8] inline-flex items-center gap-1 shrink-0">
                        View Event <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface border border-dashed border-line-strong p-14 text-center">
            <Calendar className="w-10 h-10 text-muted/60 mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-ink">No {view} events found</h2>
            <p className="text-sm text-muted mt-1">
              {search || type
                ? 'Try clearing your search or category filter.'
                : 'New chapter events will appear here as soon as organizers publish them.'}
            </p>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
