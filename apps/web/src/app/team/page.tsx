import React from 'react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { TeamDirectory } from '@/components/public/TeamDirectory';
import { getPublicTeamMembers } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const members = await getPublicTeamMembers();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[1160px] mx-auto px-6 sm:px-8 py-14 lg:py-20 space-y-12">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4285F4] dark:text-[#8AB4F8] mb-2">
            Our People
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-ink">
            Meet the GDG on Campus Team
          </h1>
          <p className="mt-3 text-muted">
            The students and faculty coordinator organizing workshops, talks, and developer
            community initiatives at Aditya University.
          </p>
        </div>

        <TeamDirectory members={members} />
      </main>

      <SiteFooter />
    </div>
  );
}
