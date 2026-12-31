import Link from 'next/link';
import { fetchEvents } from '@/lib/api';
import { HeroGradientAscii } from '@/components/editorial/HeroGradientAscii';
import { OfficialHeroLogo } from '@/components/editorial/OfficialHeroLogo';
import {
  DecryptAccent,
  GdgGradientWord,
  HeroBlurText,
  HeroRotatingWord,
  IntroTextType
} from '@/components/editorial/PageTypography';
import { StackLogoLoop } from '@/components/editorial/StackLogoLoop';
import { EventQuickViewGrid } from '@/components/editorial/EventQuickViewGrid';
import {
  HeroEntrance,
  PageReveal,
  StaggerGroup,
  StaggerItem
} from '@/components/editorial/EditorialMotion';

function dateLabel(value?: string | null) {
  if (!value) return 'Registration date to be announced';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(value));
}

export default async function HomePage() {
  let events: Awaited<ReturnType<typeof fetchEvents>>['events'] = [];
  try {
    events = (await fetchEvents({ upcoming: true, limit: 3 })).events;
  } catch {
    events = [];
  }

  const nextEvent = events[0];

  return (
    <div className="home-page">
      <section className="hero-band" aria-labelledby="home-title">
        <HeroGradientAscii />
        <div className="hero-shell">
          <HeroEntrance className="hero-copy">
            <p className="eyebrow">
              <span className="signal-dot" />{' '}
              <IntroTextType
                text={['Google Developer Groups on Campus', 'Aditya University Chapter']}
              />
            </p>
            <h1 id="home-title">
              <HeroBlurText text="Build what" className="inline-flex" />
              <br />
              <HeroRotatingWord />{' '}
              <em>
                <GdgGradientWord>here.</GdgGradientWord>
              </em>
            </h1>
            <p className="hero-lede">
              <HeroBlurText
                text="A student-led developer community at Aditya University for learning in public, making useful things, and finding your people."
                delay={28}
              />
            </p>
            <div className="hero-actions">
              <Link className="button button--ink" href="/events">
                <span className="roll-text" data-text="Explore events">
                  Explore events
                </span>{' '}
                <span className="roll-arrow" aria-hidden="true">
                  ↗
                </span>
              </Link>
              <Link className="text-link roll-link" href="/team">
                <span className="roll-text" data-text="Meet the chapter">
                  Meet the chapter
                </span>{' '}
                <span className="roll-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </div>
          </HeroEntrance>

          <div className="hero-mark hero-mark--official">
            <OfficialHeroLogo />
          </div>
        </div>
      </section>

      <div className="gdg-brand-marquee" aria-label="Chapter motto">
        <div className="gdg-brand-marquee__track">
          {[0, 1].map((dup) => (
            <div key={dup} className="gdg-brand-marquee__group" aria-hidden={dup === 1}>
              <span className="gdg-brand-marquee__item">
                <i className="gdg-brand-marquee__dot" style={{ background: '#4285F4' }} />
                GDG on Campus Aditya University
              </span>
              <span className="gdg-brand-marquee__item">
                <i className="gdg-brand-marquee__dot" style={{ background: '#EA4335' }} />
                Workshops &amp; Build Sessions
              </span>
              <span className="gdg-brand-marquee__item">
                <i className="gdg-brand-marquee__dot" style={{ background: '#FBBC04' }} />
                Learn in Public
              </span>
              <span className="gdg-brand-marquee__item">
                <i className="gdg-brand-marquee__dot" style={{ background: '#34A853' }} />
                Ship Together
              </span>
            </div>
          ))}
        </div>
      </div>

      <StackLogoLoop />

      <PageReveal>
        <section className="event-signal" aria-labelledby="next-event-title">
          <div className="event-signal__label">
            <DecryptAccent text="Next on the calendar" />
            <span className="signal-bar" />
          </div>
          {nextEvent ? (
            <div className="event-signal__content">
              <div>
                <p className="eyebrow">
                  Registration opens {dateLabel(nextEvent.registrationOpenAt)} ·{' '}
                  {nextEvent.eventType}
                </p>
                <h2 id="next-event-title">{nextEvent.title}</h2>
                <p>
                  {nextEvent.shortDescription ||
                    'Details and registration are available on the event page.'}
                </p>
              </div>
              <Link className="button button--outline" href={`/events/${nextEvent.slug}`}>
                View event <span aria-hidden="true">↗</span>
              </Link>
            </div>
          ) : (
            <div className="event-signal__content">
              <div>
                <p className="eyebrow">Calendar check</p>
                <h2 id="next-event-title">The next event is taking shape.</h2>
                <p>
                  There are no upcoming events published yet. Check back soon for workshops, talks,
                  and build sessions.
                </p>
              </div>
              <Link className="button button--outline" href="/events">
                Browse events <span aria-hidden="true">↗</span>
              </Link>
            </div>
          )}
        </section>
      </PageReveal>

      <PageReveal delay={0.05}>
        <section className="manifesto-grid" aria-label="About the chapter">
          <div className="manifesto-grid__intro">
            <p className="eyebrow">Why this chapter exists</p>
            <h2>
              Less spectators.
              <br />
              More <GdgGradientWord>builders.</GdgGradientWord>
            </h2>
          </div>
          <div className="manifesto-grid__body">
            <p>
              GDG on Campus is where curious students turn questions into projects. Come for the
              code, stay for the people who make the hard parts feel possible.
            </p>
            <StaggerGroup className="note-list">
              <StaggerItem>
                <div>
                  <strong>01</strong>
                  <span>Learn by doing</span>
                </div>
              </StaggerItem>
              <StaggerItem>
                <div>
                  <strong>02</strong>
                  <span>Share the work</span>
                </div>
              </StaggerItem>
              <StaggerItem>
                <div>
                  <strong>03</strong>
                  <span>Make room for others</span>
                </div>
              </StaggerItem>
            </StaggerGroup>
          </div>
        </section>
      </PageReveal>

      <PageReveal delay={0.05}>
        <section className="home-events" aria-labelledby="events-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">The chapter calendar</p>
              <h2 id="events-heading">
                Make time for
                <br />
                <em>something new.</em>
              </h2>
            </div>
            <Link className="text-link" href="/events">
              See all events <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <EventQuickViewGrid events={events} />
        </section>
      </PageReveal>

      <PageReveal delay={0.05}>
        <section className="closing-callout">
          <p className="eyebrow">A place to start</p>
          <h2>
            Bring the question
            <br />
            you keep <em>coming back to.</em>
          </h2>
          <div className="flex flex-wrap gap-4 relative z-10">
            <Link className="button button--ink" href="/events">
              <span className="roll-text" data-text="Find your next room">
                Find your next room
              </span>{' '}
              <span className="roll-arrow" aria-hidden="true">
                ↗
              </span>
            </Link>
            <Link
              className="button button--outline"
              href="/contact"
              style={{ borderColor: '#101114' }}
            >
              <span className="roll-text" data-text="Contact the chapter">
                Contact the chapter
              </span>
            </Link>
          </div>
        </section>
      </PageReveal>
    </div>
  );
}
