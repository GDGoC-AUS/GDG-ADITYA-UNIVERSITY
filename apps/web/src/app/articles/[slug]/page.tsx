import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { getPublicArticleBySlug } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublicArticleBySlug(slug);
  if (!article) return { title: 'Article Not Found' };
  return {
    title: article.seoTitle || article.title,
    description: article.seoDescription || article.excerpt || article.content.slice(0, 155)
  };
}

export default async function ArticleDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = await getPublicArticleBySlug(slug);

  if (!article) notFound();

  const dateLabel = new Date(
    (article.publishedAt || article.createdAt) as string
  ).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[780px] mx-auto px-5 sm:px-8 py-14 lg:py-20">
        <div className="mb-8">
          <Link
            href="/articles"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-surface text-ink border border-line hover:border-ink/40 text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All Articles
          </Link>
        </div>

        <article className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            <span className="px-3 py-1 rounded-lg bg-[#4285F4] text-white">{article.category}</span>
            <span className="font-mono text-muted">{dateLabel}</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-bold tracking-[-0.03em] text-ink leading-[1.12]">
            {article.title}
          </h1>

          <p className="text-sm text-muted pb-4 border-b border-line">
            By{' '}
            <span className="font-semibold text-ink">
              {article.authorName || 'GDG Editorial Team'}
            </span>
          </p>

          {article.coverImage && (
            <div className="aspect-[16/9] rounded-3xl overflow-hidden bg-surface-muted border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={article.coverImage}
                alt={article.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="pt-2 text-[16.5px] leading-[1.85] text-ink/90 whitespace-pre-line">
            {article.content}
          </div>

          {article.tags.length > 0 && (
            <div className="pt-8 border-t border-line flex flex-wrap gap-2">
              {article.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 rounded-lg font-mono text-xs font-medium bg-surface border border-line text-muted"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
