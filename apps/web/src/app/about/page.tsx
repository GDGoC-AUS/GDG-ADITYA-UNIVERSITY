import Link from 'next/link';
import { ThreeDImagePageflip } from '@/components/lightswind/three-d-image-pageflip';
import { EyebrowShiny, HeroBlurText } from '@/components/editorial/PageTypography';

const pillars = [
  {
    number: '01',
    title: 'Learn by doing',
    body: 'Workshops, talks, and build sessions that move from an idea to something you can run.',
    accent: '#4285F4'
  },
  {
    number: '02',
    title: 'Share the work',
    body: 'A student-led space for showing what you made, what broke, and what you learned next.',
    accent: '#EA4335'
  },
  {
    number: '03',
    title: 'Make room for others',
    body: 'A welcoming chapter for students across departments, experience levels, and disciplines.',
    accent: '#FBBC04'
  },
  {
    number: '04',
    title: 'Build with purpose',
    body: 'Technology is most useful when it helps people solve a real problem close to home.',
    accent: '#34A853'
  }
];

export const metadata = {
  title: 'About — GDG on Campus Aditya University',
  description: 'About Google Developer Groups on Campus at Aditya University.'
};

export default function AboutPage() {
  return (
    <main className="static-page">
      <section className="static-hero">
        <p className="eyebrow">
          <span className="signal-dot" /> <EyebrowShiny text="About the chapter" />
        </p>
        <h1>
          <HeroBlurText text="A place to" className="inline-flex" />
          <br />
          <em>begin building.</em>
        </h1>
        <p>
          Google Developer Groups on Campus — Aditya University is a student-led developer community
          for learning in public, making useful things, and finding your people.
        </p>
      </section>

      <section className="static-section">
        <div className="static-section__heading">
          <p className="eyebrow">What guides us</p>
          <h2>
            Four ways
            <br />
            <em>we show up.</em>
          </h2>
        </div>
        <ThreeDImagePageflip pages={pillars} />
      </section>

      <section className="static-dark">
        <p className="eyebrow">What happens here</p>
        <h2>
          Workshops. Talks.
          <br />
          Build sessions.
          <br />
          <em>Community.</em>
        </h2>
        <p>
          Come with a question, a half-finished idea, or just the time to learn something new. The
          chapter calendar is where the next room starts.
        </p>
        <Link className="button button--ink" href="/events">
          Explore events <span aria-hidden="true">↗</span>
        </Link>
      </section>
    </main>
  );
}
