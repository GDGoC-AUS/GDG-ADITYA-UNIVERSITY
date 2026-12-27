import React from 'react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { TeamDirectory } from '@/components/public/TeamDirectory';
import { ColorBarRule } from '@/components/public/MotionPrimitives';
import { getPublicTeamMembers } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const members = await getPublicTeamMembers();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <section className="gdg-editorial-grid border-b border-line">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-14 lg:py-20 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-3">
              <ColorBarRule className="w-16" />
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#4285F4] font-semibold">
                Our People
              </span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.04em] text-ink leading-[1.06]">
              Meet the GDG on Campus Team
            </h1>
            <p className="text-base sm:text-lg text-muted">
              The students and faculty coordinator organizing workshops, talks, and developer
              community initiatives at Aditya University.
            </p>
          </div>

          <div className="rounded-2xl bg-surface border border-line px-5 py-4 shrink-0 self-start md:self-auto">
            <p className="font-mono text-3xl font-bold text-ink tabular-nums">{members.length}</p>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted mt-0.5">
              Active Members
            </p>
          </div>
        </div>
      </section>

      <main className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-12 lg:py-16">
        <TeamDirectory members={members} />
      </main>

      <SiteFooter />
    </div>
  );
}
