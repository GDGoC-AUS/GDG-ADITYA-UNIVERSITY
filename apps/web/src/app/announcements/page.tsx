import Link from 'next/link';
import { AnnouncementsGlitchBand } from '@/components/editorial/AnnouncementsGlitchBand';
import {
  EyebrowShiny,
  GlitchHeadingWord,
  HeroBlurText
} from '@/components/editorial/PageTypography';
import StatusMark from '@/components/react-bits/StatusMark';

export const metadata = {
  title: 'Announcements — GDG on Campus Aditya University',
  description: 'Updates and notices from Google Developer Groups on Campus at Aditya University.'
};

export default function AnnouncementsPage() {
  return (
    <div className="announcements-page relative overflow-hidden bg-[#0c0e13] text-[#f3f4f6]">
      <AnnouncementsGlitchBand />

      <section className="intro-dark-band relative z-10 bg-transparent border-b border-white/10">
        <div className="intro-dark-band__inner">
          <div>
            <p className="eyebrow" style={{ color: '#81c995' }}>
              <EyebrowShiny text="Chapter updates" />
            </p>
            <h1>
              <GlitchHeadingWord text="Signals" className="inline-block text-[1em] font-bold" />{' '}
              &amp;
              <br />
              <em>
                <HeroBlurText text="notices." className="inline-flex" />
              </em>
            </h1>
          </div>
          <p className="intro-dark-band__lede">
            <HeroBlurText
              text="Schedules, speaker calls, recruitment windows, and important campus updates."
              delay={35}
            />
          </p>
        </div>
      </section>

      <main className="deferred-page relative z-10" style={{ paddingTop: 56 }}>
        <div className="deferred-page__notice deferred-page__notice--dark" role="status">
          <StatusMark
            status="pending"
            color="#34a853"
            size={18}
            label="Waiting for public announcements endpoint"
          />
          <span>
            The current announcements controller is event-scoped and requires authentication. Once{' '}
            <code>GET /api/announcements</code> is exposed publicly, live chapter updates will
            appear here.
          </span>
        </div>

        <Link
          className="button button--ink bg-white text-[#101114] hover:bg-[#e5e7eb]"
          href="/events"
        >
          View upcoming events <span aria-hidden="true">↗</span>
        </Link>
      </main>
    </div>
  );
}
