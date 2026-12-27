import React from 'react';
import Link from 'next/link';
import { Calendar, MapPin, ArrowRight } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { EventsFilterBar } from '@/components/public/EventsFilterBar';
import { ColorBarRule, EditorialReveal } from '@/components/public/MotionPrimitives';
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
    timeframe: view,
    limit: 50
  });

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <section className="gdg-editorial-grid border-b border-line">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-14 lg:py-20">
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-3">
              <ColorBarRule className="w-16" />
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#EA4335] font-semibold">
                Events &amp; Workshops
              </span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.04em] text-ink leading-[1.06]">
              Discover campus events
            </h1>
            <p className="text-base sm:text-lg text-muted">
              Free workshops, speaker sessions, study jams, and hackathons hosted by GDG on Campus
              Aditya University.
            </p>
          </div>
        </div>
      </section>

      <main className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-12 lg:py-16 space-y-10">
        <EventsFilterBar view={view} activeType={type} searchQuery={search} />

        {events.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event, idx) => {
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
                <EditorialReveal key={event.id} delay={Math.min(idx * 0.04, 0.24)}>
                  <Link
                    href={`/events/${event.slug}`}
                    className="group flex flex-col h-full rounded-2xl bg-surface border border-line overflow-hidden hover:border-[#4285F4] hover:-translate-y-1 transition-all"
                  >
                    <div className="aspect-[16/10] w-full bg-surface-muted relative overflow-hidden border-b border-line">
                      {event.coverImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={event.coverImage}
                          alt={event.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#141517] text-white px-4 text-center">
                          <div className="flex items-center gap-1.5" aria-hidden="true">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
                            <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335]" />
                            <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC04]" />
                            <span className="w-2.5 h-2.5 rounded-full bg-[#34A853]" />
                          </div>
                          <span className="font-mono text-[11px] uppercase tracking-wider text-[#A1A6B0]">
                            GDG on Campus · Aditya University
                          </span>
                        </div>
                      )}

                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                        <span className="px-3 py-1 rounded-lg text-[11px] font-semibold bg-[#141517] text-white truncate">
                          {event.category?.name || event.eventType}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold bg-surface text-ink border border-line shrink-0">
                          {event.mode}
                        </span>
                      </div>
                    </div>

                    <div className="p-6 flex flex-col flex-1">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-muted mb-3">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
                          {formatDate(event.startDate || event.registrationOpenAt)}
                        </span>
                        {(event.venueText || event.venue?.name) && (
                          <span className="inline-flex items-center gap-1.5 min-w-0 max-w-[180px]">
                            <MapPin className="w-3.5 h-3.5 text-[#EA4335] shrink-0" />
                            <span className="truncate">{event.venueText || event.venue?.name}</span>
                          </span>
                        )}
                      </div>

                      <h2 className="text-lg font-bold text-ink group-hover:text-[#4285F4] transition-colors line-clamp-2">
                        {event.title}
                      </h2>

                      <p className="mt-2 text-sm text-muted line-clamp-2 flex-1">
                        {event.shortDescription || 'Open campus developer event.'}
                      </p>

                      <div className="mt-5 pt-4 border-t border-line flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-[#137333] dark:text-[#34A853]">
                          Free · {availabilityText}
                        </span>
                        <span className="font-semibold text-ink inline-flex items-center gap-1 shrink-0">
                          View Event <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </EditorialReveal>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface border border-dashed border-line-strong p-14 text-center">
            <Calendar className="w-10 h-10 text-muted mx-auto mb-3" />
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
