import React from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { ColorBarRule, EditorialReveal } from '@/components/public/MotionPrimitives';
import { getPublicArticles } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function ArticlesPage() {
  const articles = await getPublicArticles(50);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <section className="gdg-editorial-grid border-b border-line">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-14 lg:py-20">
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-3">
              <ColorBarRule className="w-16" />
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#4285F4] font-semibold">
                Blog &amp; Notes
              </span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.04em] text-ink leading-[1.06]">
              Articles
            </h1>
            <p className="text-base sm:text-lg text-muted">
              Technical deep dives, workshop summaries, and engineering notes from our community.
            </p>
          </div>
        </div>
      </section>

      <main className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-12 lg:py-16">
        {articles.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {articles.map((article, idx) => (
              <EditorialReveal key={article.id} delay={Math.min(idx * 0.04, 0.24)}>
                <Link
                  href={`/articles/${article.slug}`}
                  className="group flex flex-col h-full rounded-2xl bg-surface border border-line overflow-hidden hover:border-[#4285F4] hover:-translate-y-1 transition-all"
                >
                  {article.coverImage && (
                    <div className="aspect-[16/9] bg-surface-muted overflow-hidden border-b border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={article.coverImage}
                        alt={article.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="p-6 flex flex-col flex-1">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#4285F4] mb-3">
                      {article.category}
                    </span>
                    <h2 className="text-lg font-bold text-ink group-hover:text-[#4285F4] transition-colors">
                      {article.title}
                    </h2>
                    <p className="mt-2 text-sm text-muted line-clamp-3 flex-1">
                      {article.excerpt || article.content.slice(0, 150)}
                    </p>
                    <div className="mt-5 pt-4 border-t border-line flex items-center justify-between font-mono text-[11px] text-muted">
                      <span>{article.authorName || 'GDG Editorial'}</span>
                      <span className="inline-flex items-center gap-1.5">
                        {new Date(
                          (article.publishedAt || article.createdAt) as string
                        ).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })}
                        <ArrowRight className="w-3 h-3 text-ink" />
                      </span>
                    </div>
                  </div>
                </Link>
              </EditorialReveal>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface border border-dashed border-line-strong p-14 text-center">
            <BookOpen className="w-10 h-10 text-[#4285F4] mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-ink">No articles published yet</h2>
            <p className="text-sm text-muted mt-1">
              Community editors can draft and publish articles from{' '}
              <code className="text-xs bg-surface-muted px-1.5 py-0.5 rounded border border-line">
                /admin/articles
              </code>
              .
            </p>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
