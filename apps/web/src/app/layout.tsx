import type { Metadata, Viewport } from 'next';
import './globals.css';
import Link from 'next/link';
import { Github, Instagram, Linkedin, Youtube } from 'lucide-react';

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

const footerGroups = [
  {
    title: 'Explore',
    links: [
      ['Events', '/events'],
      ['Hackathons', '/hackathons'],
      ['Gallery', '/gallery']
    ]
  },
  {
    title: 'Community',
    links: [
      ['About GDG', '/about'],
      ['Speakers', '/speakers'],
      ['Mentors', '/mentors']
    ]
  },
  {
    title: 'Account',
    links: [
      ['Dashboard', '/dashboard'],
      ['Certificates', '/dashboard/certificates'],
      ['Admin portal', '/admin/login']
    ]
  }
];

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className="min-h-screen bg-[#0b0f19] text-gray-100 antialiased selection:bg-blue-500/30 selection:text-blue-200"
      >
        <header className="border-b border-gray-800 bg-gray-950/70 backdrop-blur sticky top-0 z-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
            <Link href="/" className="flex items-center space-x-3">
              <div className="flex space-x-1 items-center" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC04]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#34A853]" />
              </div>
              <span className="font-bold tracking-tight text-white sm:text-lg">
                GDG on Campus <span className="text-gray-400 font-normal">| Aditya University</span>
              </span>
            </Link>
            <div className="flex items-center space-x-2">
              <span className="rounded-full border border-gray-700 bg-gray-900 px-2.5 py-1 text-xs text-gray-300">
                Community Platform
              </span>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">{children}</main>

        <footer className="mx-auto mt-10 max-w-6xl px-4 pb-6 sm:px-6">
          <div className="rounded-[32px] border border-white/[0.07] bg-[#090d16] p-6 shadow-2xl shadow-black/20 sm:p-8 lg:p-10">
            <div className="grid gap-10 lg:grid-cols-[1.7fr_1fr_1fr_1fr]">
              <div className="max-w-sm">
                <div className="flex items-center gap-3">
                  <div className="flex gap-1" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#4285F4]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#EA4335]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FBBC04]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#34A853]" />
                  </div>
                  <span className="font-semibold text-white">GDG on Campus</span>
                </div>
                <p className="mt-4 text-sm leading-6 text-gray-500">
                  A developer community at Aditya University for learning, building, shipping
                  and connecting through technology.
                </p>
                <div className="mt-6 flex gap-2">
                  {[
                    ['GitHub', Github, 'https://github.com'],
                    ['LinkedIn', Linkedin, 'https://linkedin.com'],
                    ['Instagram', Instagram, 'https://instagram.com'],
                    ['YouTube', Youtube, 'https://youtube.com']
                  ].map(([label, Icon, href]) => {
                    const SocialIcon = Icon as typeof Github;
                    return (
                      <a
                        key={String(label)}
                        href={String(href)}
                        aria-label={String(label)}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5 text-gray-500 transition hover:border-white/[0.14] hover:bg-white/[0.06] hover:text-white"
                      >
                        <SocialIcon className="h-4 w-4" />
                      </a>
                    );
                  })}
                </div>
              </div>

              {footerGroups.map((group) => (
                <div key={group.title}>
                  <h2 className="text-sm font-semibold text-white">{group.title}</h2>
                  <ul className="mt-4 space-y-3">
                    {group.links.map(([label, href]) => (
                      <li key={label}>
                        <Link
                          href={href}
                          className="text-sm text-gray-500 transition hover:text-white"
                        >
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="my-8 h-px bg-white/[0.07]" />

            <div className="flex flex-col gap-4 text-xs text-gray-600 sm:flex-row sm:items-center sm:justify-between">
              <p>© {new Date().getFullYear()} GDG on Campus Aditya University.</p>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Link href="/privacy" className="transition hover:text-gray-300">Privacy</Link>
                <Link href="/terms" className="transition hover:text-gray-300">Terms</Link>
                <Link href="/contact" className="transition hover:text-gray-300">Contact</Link>
              </div>
            </div>
          </div>
        </footer>

        <div
          aria-hidden="true"
          className="pointer-events-none -mt-2 overflow-hidden select-none"
        >
          <div className="mx-auto max-w-[1500px] whitespace-nowrap text-center text-[clamp(7rem,22vw,20rem)] font-semibold leading-[0.72] tracking-[-0.08em] text-white/[0.075]">
            Codeblooded
          </div>
        </div>
      </body>
    </html>
  );
}
