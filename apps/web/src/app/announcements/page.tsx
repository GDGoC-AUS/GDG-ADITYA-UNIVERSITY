import React from 'react';
import Link from 'next/link';
import { Megaphone, Pin } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { ColorBarRule, EditorialReveal } from '@/components/public/MotionPrimitives';
import { getPublicAnnouncements } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function AnnouncementsPage() {
  const announcements = await getPublicAnnouncements();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <section className="gdg-editorial-grid border-b border-line">
        <div className="max-w-[960px] mx-auto px-5 sm:px-8 py-14 lg:py-20">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <ColorBarRule className="w-16" />
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#34A853] font-semibold">
                Updates
              </span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.04em] text-ink leading-[1.06]">
              Announcements
            </h1>
            <p className="text-base sm:text-lg text-muted">
              Important chapter notices, recruitment openings, and event updates.
            </p>
          </div>
        </div>
      </section>

      <main className="max-w-[960px] mx-auto px-5 sm:px-8 py-12 lg:py-16">
        {announcements.length > 0 ? (
          <div className="space-y-4">
            {announcements.map((item, idx) => (
              <EditorialReveal key={item.id} delay={Math.min(idx * 0.04, 0.2)}>
                <article className="rounded-2xl bg-surface border border-line p-6 sm:p-7 space-y-3 hover:border-ink/40 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {item.isPinned && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#FBBC04] text-[#141517]">
                          <Pin className="w-3 h-3" /> Pinned
                        </span>
                      )}
                      {item.event && (
                        <Link
                          href={`/events/${item.event.slug}`}
                          className="text-xs font-semibold text-[#4285F4] hover:underline"
                        >
                          {item.event.title}
                        </Link>
                      )}
                    </div>
                    <span className="font-mono text-xs text-muted">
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
              </EditorialReveal>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface border border-dashed border-line-strong p-14 text-center">
            <Megaphone className="w-10 h-10 text-[#34A853] mx-auto mb-3" />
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
