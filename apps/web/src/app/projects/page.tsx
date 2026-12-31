import Link from 'next/link';
import { ProjectsThreadsBand } from '@/components/editorial/ProjectsThreadsBand';
import {
  DecryptAccent,
  GdgGradientWord,
  HeroBlurText
} from '@/components/editorial/PageTypography';
import StatusMark from '@/components/react-bits/StatusMark';

export const metadata = {
  title: 'Projects — GDG on Campus Aditya University',
  description: 'Open software projects built by students at Aditya University.'
};

export default function ProjectsPage() {
  return (
    <div className="projects-page projects-page--immersive relative overflow-hidden">
      <ProjectsThreadsBand />

      <section className="intro-dark-band projects-intro-transparent relative z-10">
        <div className="intro-dark-band__inner">
          <div>
            <p className="eyebrow" style={{ color: '#9ec5fe' }}>
              <DecryptAccent text="Student software" />
            </p>
            <h1>
              <HeroBlurText text="Built in the" className="inline-flex" />
              <br />
              <em>
                <GdgGradientWord>open.</GdgGradientWord>
              </em>
            </h1>
          </div>
          <p className="intro-dark-band__lede">
            <HeroBlurText
              text="Open-source tools, hackathon prototypes, and campus experiments shipped by developers."
              delay={35}
            />
          </p>
        </div>
      </section>

      <main className="deferred-page relative z-10" style={{ paddingTop: 56 }}>
        <div className="deferred-page__notice deferred-page__notice--dark" role="status">
          <StatusMark
            status="pending"
            color="#fbbc04"
            size={18}
            label="Waiting for public projects endpoint"
          />
          <span>
            Requires <code>GET /api/projects?featured=true|false</code> (documented in{' '}
            <code>docs/public-content-api-requirements.md</code>). No fabricated projects are shown.
          </span>
        </div>
        <Link
          className="button button--ink bg-white text-[#101114] hover:bg-[#e5e7eb]"
          href="/events"
        >
          Explore live events <span aria-hidden="true">↗</span>
        </Link>
      </main>
    </div>
  );
}
