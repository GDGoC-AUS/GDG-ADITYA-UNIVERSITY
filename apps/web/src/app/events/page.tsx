import { Suspense } from 'react';
import Link from 'next/link';
import { fetchEvents } from '@/lib/api';
import { EventsLightTunnelBand } from '@/components/editorial/EventsLightTunnelBand';
import { EventsFilterControls } from '@/components/editorial/EventsFilterControls';
import { EyebrowShiny, GdgGradientWord, HeroBlurText } from '@/components/editorial/PageTypography';
import { ThreeDSlider } from '@/components/lightswind/three-d-slider';

function dateLabel(value?: string | null) {
  if (!value) return 'Registration date to be announced';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(value));
}

export default async function EventsPage({
  searchParams
}: {
  searchParams: Promise<{ search?: string; type?: string; mode?: string; page?: string }>;
}) {
  const params = await searchParams;
  let data: Awaited<ReturnType<typeof fetchEvents>> | null = null;
  let error = false;
  try {
    data = await fetchEvents({
      search: params.search,
      eventType: params.type,
      mode: params.mode,
      page: params.page ? Number(params.page) : 1
    });
  } catch {
    error = true;
  }

  return (
    <div className="events-wrapper events-wrapper--immersive">
      <EventsLightTunnelBand />

      <section className="intro-dark-band events-intro-transparent">
        <div className="intro-dark-band__inner">
          <div>
            <p className="eyebrow" style={{ color: '#f28b82' }}>
              <EyebrowShiny text="The chapter calendar" />
            </p>
            <h1>
              <HeroBlurText text="Rooms for" className="inline-flex" />
              <br />
              <em>
                <GdgGradientWord>curiosity.</GdgGradientWord>
              </em>
            </h1>
          </div>
          <p className="intro-dark-band__lede">
            <HeroBlurText
              text="Workshops, build sessions, talks, and the occasional beautiful detour. Find the next thing worth showing up for."
              delay={30}
            />
          </p>
        </div>
      </section>

      <div
        className="events-page events-content-over-tunnel"
        style={{
          width: 'min(1200px, calc(100% - 40px))',
          margin: '0 auto',
          padding: '48px 0 120px'
        }}
      >
        <Suspense fallback={null}>
          <EventsFilterControls
            initialSearch={params.search || ''}
            initialType={params.type || ''}
            initialMode={params.mode || ''}
          />
        </Suspense>

        {!error && data && data.events.length > 0 ? (
          <section style={{ marginTop: 36 }} aria-label="Featured event gallery">
            <ThreeDSlider
              items={data.events.map((event) => ({
                id: event.id,
                title: event.title,
                subtitle: `${dateLabel(event.registrationOpenAt)} · ${event.mode}`,
                image: event.coverImage ?? null,
                href: `/events/${event.slug}`
              }))}
            />
          </section>
        ) : null}

        {error || !data ? (
          <div className="empty-note events-empty-dark" style={{ marginTop: 32 }}>
            Events are temporarily unavailable. Please try again shortly.
          </div>
        ) : data.events.length === 0 ? (
          <div className="empty-note events-empty-dark" style={{ marginTop: 32 }}>
            No events match this view yet. Check back when the next one is published.
          </div>
        ) : (
          <section style={{ marginTop: 32 }} aria-label="Published events">
            <div className="event-list events-list-dark">
              {data.events.map((event) => (
                <Link
                  key={event.id}
                  href={`/events/${event.slug}`}
                  className="event-row event-row--dark"
                >
                  <span className="event-row__date">{dateLabel(event.registrationOpenAt)}</span>
                  <span className="event-row__title">
                    {event.title}
                    <small
                      style={{
                        display: 'block',
                        color: '#9ca3af',
                        fontSize: 12,
                        fontWeight: 400,
                        marginTop: 7
                      }}
                    >
                      {event.shortDescription || event.eventType}
                    </small>
                  </span>
                  <span className="event-row__meta">
                    {event.mode} <span aria-hidden="true">↗</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
