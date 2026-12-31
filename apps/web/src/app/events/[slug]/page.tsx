import { fetchEventBySlug } from '@/lib/api';
import { notFound } from 'next/navigation';
import Image from 'next/image';
import { Metadata } from 'next';
import EventRegistrationSection from '@/components/events/EventRegistrationSection';

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  try {
    const event = await fetchEventBySlug((await params).slug);
    return {
      title: `${event.title} — GDG Aditya University`,
      description: event.shortDescription || event.description || undefined
    };
  } catch {
    return { title: 'Event not found' };
  }
}

function formatDate(value?: string | null) {
  return value
    ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(value))
    : 'To be announced';
}

export default async function EventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  let event;
  try {
    event = await fetchEventBySlug((await params).slug);
  } catch {
    notFound();
  }
  const confirmed = event._count?.registrations || 0;
  const full = Boolean(event.capacity && confirmed >= event.capacity);
  const open = event.status === 'REGISTRATION_OPEN' || event.status === 'PUBLISHED';
  return (
    <main className="event-detail">
      <div className="event-detail__top">
        <span className="eyebrow">
          {event.eventType} · {event.mode}
        </span>
        <span className={`event-status event-status--${open ? 'open' : 'quiet'}`}>
          {event.status.replace(/_/g, ' ')}
        </span>
      </div>
      {event.coverImage && (
        <div className="event-detail__image">
          <Image
            src={event.coverImage}
            alt={event.title}
            fill
            unoptimized
            sizes="(max-width: 1200px) 100vw, 1200px"
          />
        </div>
      )}
      <div className="event-detail__grid">
        <article>
          <h1>{event.title}</h1>
          {event.shortDescription && <p className="event-detail__lede">{event.shortDescription}</p>}
          {event.description && (
            <section className="event-detail__section">
              <h2>About this event</h2>
              <div className="event-detail__copy">{event.description}</div>
            </section>
          )}
          {event.venue && (
            <section className="event-detail__section">
              <h2>Where it happens</h2>
              <p>
                <strong>{event.venue.name}</strong>
                {event.venue.address && (
                  <>
                    <br />
                    {event.venue.address}
                  </>
                )}
                {event.venue.building && (
                  <>
                    <br />
                    {event.venue.building}
                    {event.venue.room ? ` · ${event.venue.room}` : ''}
                  </>
                )}
              </p>
              {event.venue.mapsUrl && (
                <a
                  className="text-link"
                  href={event.venue.mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in maps <span aria-hidden="true">↗</span>
                </a>
              )}
            </section>
          )}
          {event.eventSpeakers?.length ? (
            <section className="event-detail__section">
              <h2>People in the room</h2>
              <div className="speaker-list">
                {event.eventSpeakers.map((item) => (
                  <div key={item.id} className="speaker">
                    <strong>{item.speaker.name}</strong>
                    <span>{item.speaker.designation || item.topic || 'Speaker'}</span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </article>
        <aside className="event-detail__aside">
          <h2>Event details</h2>
          <dl>
            <div>
              <dt>Registration opens</dt>
              <dd>{formatDate(event.registrationOpenAt)}</dd>
            </div>
            {event.registrationCloseAt && (
              <div>
                <dt>Registration closes</dt>
                <dd>{formatDate(event.registrationCloseAt)}</dd>
              </div>
            )}
            {event.capacity && (
              <div>
                <dt>Capacity</dt>
                <dd>
                  {confirmed} / {event.capacity}
                </dd>
              </div>
            )}
            {event.minTeamSize && (
              <div>
                <dt>Team size</dt>
                <dd>
                  {event.minTeamSize}–{event.maxTeamSize} people
                </dd>
              </div>
            )}
          </dl>
          <EventRegistrationSection event={event} isRegistrationOpen={open} isFull={full} />
        </aside>
      </div>
    </main>
  );
}
