import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import { PublicFooter } from '@/components/public-footer';
import { SiteHeader } from '@/components/site-header';
import { GdgLoader } from '@/components/gdg-loader';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'GDG on Campus — Aditya University',
    template: '%s | GDG on Campus Aditya University'
  },
  description:
    'Google Developer Groups on Campus at Aditya University. A community of developers, designers, and innovators building the future of technology together.',
  keywords: [
    'GDG on Campus',
    'Google Developer Groups',
    'Aditya University',
    'Workshops',
    'Hackathons',
    'Developer Community'
  ],
  authors: [{ name: 'GDG Aditya University Core Team' }],
  alternates: {
    canonical: '/'
  },
  openGraph: {
    type: 'website',
    siteName: 'GDG on Campus — Aditya University',
    title: 'GDG on Campus — Aditya University',
    description:
      'Student-led developer community at Aditya University hosting free workshops, talks, study jams, and hackathons.',
    url: SITE_URL
  },
  twitter: {
    card: 'summary_large_image',
    title: 'GDG on Campus — Aditya University',
    description:
      'Student-led developer community at Aditya University hosting free workshops, talks, study jams, and hackathons.'
  }
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f7f7f2'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <GdgLoader />
        <SiteHeader />

        <main>{children}</main>

        <PublicFooter />
        <Analytics />
      </body>
    </html>
  );
}
