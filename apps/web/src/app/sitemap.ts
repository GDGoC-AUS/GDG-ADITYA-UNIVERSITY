import type { MetadataRoute } from 'next';
import { getPublicArticles, getPublicEvents } from '@/lib/public-api';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths = [
    '',
    '/about',
    '/events',
    '/team',
    '/projects',
    '/articles',
    '/announcements',
    '/contact',
    '/privacy',
    '/terms'
  ];

  const [events, articles] = await Promise.all([
    getPublicEvents({ limit: 50 }).catch(() => []),
    getPublicArticles(50).catch(() => [])
  ]);

  return [
    ...staticPaths.map((p) => ({
      url: `${SITE_URL}${p}`,
      lastModified: new Date()
    })),
    ...events.map((e) => ({
      url: `${SITE_URL}/events/${e.slug}`,
      lastModified: e.startDate ? new Date(e.startDate) : new Date()
    })),
    ...articles.map((a) => ({
      url: `${SITE_URL}/articles/${a.slug}`,
      lastModified: a.publishedAt ? new Date(String(a.publishedAt)) : new Date()
    }))
  ];
}
