import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PublicFooter } from '@/components/public-footer';
import { SiteHeader } from '@/components/site-header';
import { GdgLoader } from '@/components/gdg-loader';

export const metadata: Metadata = {
  title: 'GDG on Campus — Aditya University',
  description:
    'Official event management, hackathons, and community platform for Google Developer Groups on Campus at Aditya University.',
  keywords: ['GDG', 'Google Developer Groups', 'Aditya University', 'Tech Events', 'Hackathons'],
  authors: [{ name: 'GDG Aditya University Core Team' }]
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
      </body>
    </html>
  );
}
