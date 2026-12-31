import Link from 'next/link';
import { ContactWaveBg } from '@/components/editorial/PageAmbientBackgrounds';
import { EyebrowShiny, GdgGradientWord, HeroBlurText } from '@/components/editorial/PageTypography';
import StatusMark from '@/components/react-bits/StatusMark';

export const metadata = {
  title: 'Contact — GDG on Campus Aditya University',
  description: 'Get in touch with Google Developer Groups on Campus at Aditya University.'
};

export default function ContactPage() {
  return (
    <div className="contact-page relative overflow-hidden">
      <ContactWaveBg />

      <section className="intro-light-band relative z-10 bg-transparent border-b border-[rgba(27,28,30,0.08)]">
        <div className="intro-light-band__inner">
          <div>
            <p className="eyebrow">
              <span className="signal-dot" /> <EyebrowShiny text="Get in touch" />
            </p>
            <h1>
              <HeroBlurText text="Start a" className="inline-flex" />
              <br />
              <em>
                <GdgGradientWord>conversation.</GdgGradientWord>
              </em>
            </h1>
          </div>
          <p className="intro-light-band__lede">
            <HeroBlurText
              text="Reach out about speaking at a workshop, collaborating on a build sprint, or joining the chapter."
              delay={35}
            />
          </p>
        </div>
      </section>

      <main className="deferred-page relative z-10" style={{ paddingTop: 56 }}>
        <div className="deferred-page__notice" role="status">
          <StatusMark
            status="pending"
            color="#4285f4"
            size={18}
            label="Waiting for public contact submission endpoint"
          />
          <span>
            Requires <code>POST /api/contact</code> with validation and rate limiting (documented in{' '}
            <code>docs/public-content-api-requirements.md</code>). No nonfunctional submission form
            is rendered.
          </span>
        </div>
        <Link className="button button--ink" href="/events">
          Explore live events <span aria-hidden="true">↗</span>
        </Link>
      </main>
    </div>
  );
}
