import Link from 'next/link';
import { API_URL } from '@/lib/api';
import { TeamMagnetLinesBand } from '@/components/editorial/TeamMagnetLinesBand';
import { EyebrowShiny, GdgGradientWord, HeroBlurText } from '@/components/editorial/PageTypography';
import { TeamGroupShowcase, type PublicTeamMember } from '@/components/editorial/TeamGroupShowcase';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Team — GDG on Campus Aditya University',
  description:
    'Meet the students and organizers of Google Developer Groups on Campus at Aditya University.'
};

async function fetchPublicTeam(): Promise<PublicTeamMember[]> {
  try {
    const res = await fetch(`${API_URL}/api/v1/team-members`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export default async function TeamPage() {
  const members = await fetchPublicTeam();

  return (
    <div className="team-page relative overflow-hidden">
      <TeamMagnetLinesBand />

      <section className="intro-light-band relative z-10 bg-transparent border-b border-[rgba(27,28,30,0.08)]">
        <div className="intro-light-band__inner">
          <div>
            <p className="eyebrow">
              <span className="signal-dot" /> <EyebrowShiny text="People & chapter groups" />
            </p>
            <h1>
              <HeroBlurText text="The students" className="inline-flex" />
              <br />
              <em>
                <GdgGradientWord>behind the room.</GdgGradientWord>
              </em>
            </h1>
          </div>
          <p className="intro-light-band__lede">
            <HeroBlurText
              text="Organizers, designers, engineers, and community builders across Aditya University."
              delay={35}
            />
          </p>
        </div>
      </section>

      <main className="deferred-page relative z-10" style={{ paddingTop: 56 }}>
        <TeamGroupShowcase members={members} />

        <div className="mt-10 flex flex-wrap gap-3">
          <Link className="button button--ink" href="/events">
            Explore live events <span aria-hidden="true">↗</span>
          </Link>
          <Link className="button button--outline" href="/about">
            About the chapter
          </Link>
        </div>
      </main>
    </div>
  );
}
