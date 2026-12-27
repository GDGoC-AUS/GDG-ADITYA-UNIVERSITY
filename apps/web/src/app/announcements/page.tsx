import React from 'react';
import Link from 'next/link';
import { Megaphone, Pin } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { getPublicAnnouncements } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function AnnouncementsPage() {
  const announcements = await getPublicAnnouncements();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[860px] mx-auto px-6 sm:px-8 py-14 lg:py-20 space-y-10">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#137333] dark:text-[#81C995] mb-2">
            Updates
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-ink">Announcements</h1>
          <p className="mt-3 text-muted">
            Important chapter notices, recruitment openings, and event updates.
          </p>
        </div>

        {announcements.length > 0 ? (
          <div className="space-y-4">
            {announcements.map((item) => (
              <article
                key={item.id}
                className="rounded-3xl bg-surface border border-line p-6 sm:p-7 space-y-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {item.isPinned && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF7E0] text-[#9a5700] dark:bg-[#352a14] dark:text-[#FDD663]">
                        <Pin className="w-3 h-3" /> Pinned
                      </span>
                    )}
                    {item.event && (
                      <Link
                        href={`/events/${item.event.slug}`}
                        className="text-xs font-medium text-[#1967d2] dark:text-[#8AB4F8] hover:underline"
                      >
                        {item.event.title}
                      </Link>
                    )}
                  </div>
                  <span className="text-xs text-muted">
                    {new Date(item.publishedAt || item.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-ink">{item.title}</h2>
                <p className="text-sm text-muted leading-relaxed whitespace-pre-line">
                  {item.content}
                </p>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl bg-surface border border-dashed border-line-strong p-14 text-center">
            <Megaphone className="w-10 h-10 text-[#34A853]/60 mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-ink">No announcements right now</h2>
            <p className="text-sm text-muted mt-1">
              Check back soon for chapter updates and schedule changes.
            </p>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
