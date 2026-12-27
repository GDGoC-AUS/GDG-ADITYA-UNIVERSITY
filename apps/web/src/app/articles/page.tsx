import React from 'react';
import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { getPublicArticles } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function ArticlesPage() {
  const articles = await getPublicArticles(50);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[1160px] mx-auto px-6 sm:px-8 py-14 lg:py-20 space-y-12">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4285F4] dark:text-[#8AB4F8] mb-2">
            Blog & Notes
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-ink">Articles</h1>
          <p className="mt-3 text-muted">
            Technical deep dives, workshop summaries, and engineering notes from our community.
          </p>
        </div>

        {articles.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {articles.map((article) => (
              <Link
                key={article.id}
                href={`/articles/${article.slug}`}
                className="group flex flex-col rounded-3xl bg-surface border border-line overflow-hidden hover:border-line-strong hover:shadow-[0_14px_30px_rgba(15,23,42,0.07)] dark:hover:shadow-none hover:-translate-y-0.5 transition-all"
              >
                {article.coverImage && (
                  <div className="aspect-[16/9] bg-surface-muted overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={article.coverImage}
                      alt={article.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                      loading="lazy"
                    />
                  </div>
                )}
                <div className="p-6 flex flex-col flex-1">
                  <span className="text-xs font-semibold text-[#1967d2] dark:text-[#8AB4F8] mb-2">
                    {article.category}
                  </span>
                  <h2 className="text-lg font-bold text-ink group-hover:text-[#4285F4] dark:group-hover:text-[#8AB4F8] transition-colors">
                    {article.title}
                  </h2>
                  <p className="mt-2 text-sm text-muted line-clamp-3 flex-1">
                    {article.excerpt || article.content.slice(0, 150)}
                  </p>
                  <div className="mt-5 pt-4 border-t border-line flex items-center justify-between text-xs text-muted">
                    <span>{article.authorName || 'GDG Editorial'}</span>
                    <span>
                      {new Date(
                        (article.publishedAt || article.createdAt) as string
                      ).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl bg-surface border border-dashed border-line-strong p-14 text-center">
            <BookOpen className="w-10 h-10 text-[#4285F4]/60 mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-ink">No articles published yet</h2>
            <p className="text-sm text-muted mt-1">
              Community editors can draft and publish articles from{' '}
              <code className="text-xs bg-surface-muted px-1.5 py-0.5 rounded">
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
