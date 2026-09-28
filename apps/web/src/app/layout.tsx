import type { Metadata, Viewport } from 'next';
import './globals.css';
import { LayoutShell } from '@/components/layout-shell';

export const metadata: Metadata = {
  title: 'GDG on Campus - Aditya University',
  description:
    'Official event management, hackathons, and community platform for Google Developer Groups on Campus at Aditya University.',
  keywords: ['GDG', 'Google Developer Groups', 'Aditya University', 'Tech Events', 'Hackathons'],
  authors: [{ name: 'GDG Aditya University Core Team' }]
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b0f19'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0b0f19] text-gray-100 antialiased selection:bg-blue-500/30 selection:text-blue-200">
        <LayoutShell>{children}</LayoutShell>
      </body>
    </html>
  );
}
