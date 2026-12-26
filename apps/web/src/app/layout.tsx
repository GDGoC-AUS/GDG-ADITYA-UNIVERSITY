import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import { GlassAppProvider } from '@/components/providers/GlassAppProvider';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap'
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-inter',
  display: 'swap'
});

export const metadata: Metadata = {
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
  ]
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
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${inter.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased selection:bg-[#4285F4]/25 selection:text-[#174ea6] dark:selection:text-[#8AB4F8]">
        <GlassAppProvider>{children}</GlassAppProvider>
      </body>
    </html>
  );
}
