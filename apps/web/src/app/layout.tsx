import type { Metadata, Viewport } from 'next';
import './globals.css';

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
        <header className="border-b border-gray-800 bg-gray-950/70 backdrop-blur sticky top-0 z-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="flex space-x-1 items-center">
                <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC04]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#34A853]" />
              </div>
              <span className="font-bold tracking-tight text-white sm:text-lg">
                GDG on Campus <span className="text-gray-400 font-normal">| Aditya University</span>
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-xs px-2.5 py-1 rounded-full border border-gray-700 bg-gray-900 text-gray-300">
                Phase 1 Foundation
              </span>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">{children}</main>

        <footer className="border-t border-gray-800/80 mt-16 py-8 text-center text-xs text-gray-500">
          <p>
            © {new Date().getFullYear()} GDG on Campus Aditya University. Production Baseline
            Foundation.
          </p>
        </footer>
      </body>
    </html>
  );
}
