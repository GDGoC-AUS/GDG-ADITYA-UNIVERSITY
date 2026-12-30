import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { GlassAppProvider } from '@/components/providers/GlassAppProvider';
import './globals.css';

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
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f9fb' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0d12' }
  ]
};

const THEME_INIT_SCRIPT = `(function(){try{var k='gdg-theme';var s=localStorage.getItem(k);var d=s==='dark'||(s!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;if(d){r.classList.add('dark');r.style.colorScheme='dark';r.dataset.theme='dark';}else{r.classList.remove('dark');r.style.colorScheme='light';r.dataset.theme='light';}}catch(e){}})();`;

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased selection:bg-[#4285F4]/25 selection:text-[#174ea6] dark:selection:text-[#8AB4F8]">
        <GlassAppProvider>{children}</GlassAppProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
