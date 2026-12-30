'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AuroraTextEffect } from '@/components/lightswind/aurora-text-effect';

const groups = [
  {
    title: 'Explore',
    links: [
      ['Home', '/'],
      ['Events', '/events'],
      ['Team', '/team'],
      ['Projects', '/projects'],
      ['Updates', '/announcements']
    ]
  },
  {
    title: 'Chapter',
    links: [
      ['About', '/about'],
      ['Contact', '/contact'],
      ['Member sign in', '/login'],
      ['Dashboard', '/dashboard'],
      ['Admin portal', '/admin/login']
    ]
  }
] as const;

export function PublicFooter() {
  const pathname = usePathname();
  if (!pathname || pathname.startsWith('/admin')) return null;

  return (
    <footer className="public-footer-dark dark bg-black">
      <div className="footer-gdg-ribbon" aria-hidden="true">
        <span style={{ background: '#4285f4' }} />
        <span style={{ background: '#ea4335' }} />
        <span style={{ background: '#fbbc04' }} />
        <span style={{ background: '#34a853' }} />
      </div>

      <div className="public-footer-dark__inner pb-0">
        {/* Info section above the giant Aurora GDGoC AUS display */}
        <div className="public-footer-dark__brand-mark flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <Image
              src="/gdg-aditya-logo.svg"
              alt="GDG on Campus logo"
              width={48}
              height={28}
              className="shrink-0"
            />
            <span className="text-sm sm:text-base font-medium text-[#e5e7eb]">
              Google Developer Groups on Campus &bull; Aditya University
            </span>
          </div>
          <p className="text-sm font-semibold text-[#9ec5fe]">
            Build. Learn. Ship together.
          </p>
        </div>

        <div className="public-footer-dark__grid">
          <div className="max-w-sm">
            <p className="text-sm leading-6 text-[#d1d5db]">
              A student-led developer community at Aditya University for learning, building,
              shipping, and connecting through technology.
            </p>
          </div>

          {groups.map((group) => (
            <div key={group.title}>
              <h2 className="text-sm font-semibold text-white tracking-normal leading-normal">
                {group.title}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {group.links.map(([label, href]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="text-sm text-[#d1d5db] transition-colors duration-300 hover:text-white"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="public-footer-dark__bar">
          <p>© {new Date().getFullYear()} Google Developer Groups on Campus — Aditya University.</p>
          <div className="flex flex-wrap gap-5">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/contact">Contact</Link>
          </div>
        </div>
      </div>

      {/* Prominent AuroraTextEffect brand mark at the bottom of the footer */}
      <div className="w-full overflow-hidden bg-black px-3 pt-4 pb-6">
        <AuroraTextEffect
          text="GDGoC AUS"
          className="bg-black w-full"
          textClassName="text-white leading-[0.95] whitespace-nowrap"
          fontSize="clamp(2.8rem, 15.5vw, 13.5rem)"
          blurAmount="blur-none"
          colors={{
            first: 'bg-[#4285F4]',
            second: 'bg-[#EA4335]',
            third: 'bg-[#FBBC04]',
            fourth: 'bg-[#34A853]'
          }}
          animationSpeed={{
            border: 6,
            first: 5,
            second: 6,
            third: 4,
            fourth: 8
          }}
        />
      </div>
    </footer>
  );
}
