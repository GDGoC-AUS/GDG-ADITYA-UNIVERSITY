import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass';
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

export default async function ArticleDetailPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getPublicArticleBySlug(slug);

  if (!article) notFound();

  const dateLabel = new Date(
    (article.publishedAt || article.createdAt) as string
  ).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[780px] mx-auto px-6 sm:px-8 py-14 lg:py-20">
        <div className="mb-8">
          <GlassButton
            asChild
            size="sm"
            material="tinted"
            icon={<ArrowLeft />}
            iconPosition="start"
            className="bg-surface text-ink dark:bg-surface-elevated border border-line"
          >
            <Link href="/articles">All Articles</Link>
          </GlassButton>
        </div>

        <article className="space-y-6">
          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="px-3 py-1 rounded-full bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1a2944] dark:text-[#8AB4F8]">
              {article.category}
            </span>
            <span className="text-muted font-medium">{dateLabel}</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink leading-[1.18]">
            {article.title}
          </h1>

          <p className="text-sm text-muted">
            By{' '}
            <span className="font-semibold text-ink">
              {article.authorName || 'GDG Editorial Team'}
            </span>
          </p>

          {article.coverImage && (
            <div className="aspect-[16/9] rounded-3xl overflow-hidden bg-surface-muted border border-line shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:shadow-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={article.coverImage}
                alt={article.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="pt-4 text-[16.5px] leading-[1.85] text-ink/90 whitespace-pre-line">
            {article.content}
          </div>

          {article.tags.length > 0 && (
            <div className="pt-8 border-t border-line flex flex-wrap gap-2">
              {article.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 rounded-full text-xs font-medium bg-surface border border-line text-muted"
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
