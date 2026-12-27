import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Mail, MapPin } from 'lucide-react';
import { GdgLogo } from './GdgLogo';

/**
 * Large, monumental signature footer inspired by expressive editorial scale
 * with an unmistakable GDG on Campus — Aditya University charcoal + 4-color identity.
 * 100% solid surfaces, zero glassmorphism.
 */
export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-24 bg-[#141517] text-[#F5F5F6] border-t border-[#2A2D34] overflow-hidden">
      {/* Bold 4-color Google structural top ribbon */}
      <div className="h-2 w-full grid grid-cols-4" aria-hidden="true">
        <div className="bg-[#4285F4]" />
        <div className="bg-[#EA4335]" />
        <div className="bg-[#FBBC04]" />
        <div className="bg-[#34A853]" />
      </div>

      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 pt-16 lg:pt-24 pb-10">
        {/* Top CTA Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-14 lg:pb-20 border-b border-[#2A2D34]">
          <div className="lg:col-span-6 space-y-5">
            <Link href="/" className="inline-flex items-center gap-3.5">
              <span className="inline-flex items-center justify-center w-12 h-9 rounded-xl bg-[#202227] border border-[#343842]">
                <GdgLogo className="w-8 h-5" />
              </span>
              <div>
                <p className="font-bold text-white text-base leading-tight tracking-tight">
                  GDG on Campus
                </p>
                <p className="text-xs text-[#9BA1AE] mt-0.5">Aditya University · Surampalem</p>
              </div>
            </Link>

            <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-[-0.03em] leading-[1.08] text-white max-w-lg">
              Build with students who love shipping real software.
            </h2>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/events"
                className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-[#4285F4] hover:bg-[#3372dc] text-white text-sm font-semibold transition-colors"
              >
                Explore Events
                <ArrowUpRight className="w-4 h-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-[#202227] hover:bg-[#2A2D34] text-white border border-[#343842] text-sm font-semibold transition-colors"
              >
                Get in Touch
              </Link>
            </div>
          </div>

          {/* Sitemap Columns */}
          <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-8 lg:pl-8">
            <div className="space-y-4">
              <h3 className="text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-[#FBBC04]">
                Community
              </h3>
              <ul className="space-y-3 text-sm text-[#C4C9D4]">
                <li>
                  <Link href="/about" className="hover:text-white transition-colors">
                    About Chapter
                  </Link>
                </li>
                <li>
                  <Link href="/team" className="hover:text-white transition-colors">
                    Our Team
                  </Link>
                </li>
                <li>
                  <Link href="/projects" className="hover:text-white transition-colors">
                    Student Projects
                  </Link>
                </li>
                <li>
                  <Link href="/announcements" className="hover:text-white transition-colors">
                    Announcements
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-[#4285F4]">
                Explore
              </h3>
              <ul className="space-y-3 text-sm text-[#C4C9D4]">
                <li>
                  <Link href="/events" className="hover:text-white transition-colors">
                    All Events
                  </Link>
                </li>
                <li>
                  <Link href="/events?view=past" className="hover:text-white transition-colors">
                    Past Sessions
                  </Link>
                </li>
                <li>
                  <Link href="/articles" className="hover:text-white transition-colors">
                    Articles
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-white transition-colors">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1 space-y-4">
              <h3 className="text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-[#34A853]">
                Connect
              </h3>
              <ul className="space-y-3 text-sm text-[#C4C9D4]">
                <li>
                  <a
                    href="mailto:gdgaus.support@gmail.com"
                    className="inline-flex items-start gap-2 hover:text-white transition-colors break-all"
                  >
                    <Mail className="w-4 h-4 mt-0.5 shrink-0 text-[#EA4335]" />
                    <span>gdgaus.support@gmail.com</span>
                  </a>
                </li>
                <li className="inline-flex items-start gap-2 text-[#9BA1AE]">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[#34A853]" />
                  <span>Aditya University, Surampalem, AP</span>
                </li>
                <li className="pt-2">
                  <Link
                    href="/admin/login"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white px-3.5 py-2 rounded-lg bg-[#202227] border border-[#343842] hover:border-[#4285F4] transition-colors"
                  >
                    Organizer Portal
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Monumental Signature Wordmark */}
        <div className="py-10 lg:py-14 select-none" aria-hidden="true">
          <div className="flex items-end justify-between gap-4">
            <p className="font-bold tracking-[-0.05em] leading-[0.86] text-[clamp(3.25rem,13.5vw,12.5rem)] text-white">
              <span>GDG</span>
              <span className="text-[#4285F4]">.</span>
              <span>AU</span>
            </p>
            <div className="hidden md:flex flex-col items-end gap-2 pb-2 lg:pb-5">
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full bg-[#4285F4]" />
                <span className="w-3.5 h-3.5 rounded-full bg-[#EA4335]" />
                <span className="w-3.5 h-3.5 rounded-full bg-[#FBBC04]" />
                <span className="w-3.5 h-3.5 rounded-full bg-[#34A853]" />
              </div>
              <span className="font-mono text-xs uppercase tracking-[0.18em] text-[#9BA1AE]">
                Learn · Build · Connect
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="pt-6 border-t border-[#2A2D34] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#9BA1AE]">
          <p>© {year} Google Developer Groups on Campus — Aditya University.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-white transition-colors">
              Terms of Service
            </Link>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#6F7582]">
              Free · Open · Student-Led
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
