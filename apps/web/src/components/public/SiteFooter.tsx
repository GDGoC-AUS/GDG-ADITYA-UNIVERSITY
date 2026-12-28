import React from 'react';
import Link from 'next/link';
import { GlassLinkButton } from '@/components/shared/GlassLinkButton';
import { GdgLogo } from './GdgLogo';
import { TotalVisitorsCounter } from './TotalVisitorsCounter';

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-surface border-t border-line mt-24">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-8 lg:px-12 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-3">
              <span className="inline-flex items-center justify-center p-2 rounded-xl bg-surface-muted border border-line">
                <GdgLogo className="w-8 h-5" />
              </span>
              <div>
                <p className="font-bold text-ink leading-tight">GDG on Campus</p>
                <p className="text-xs text-muted">Aditya University</p>
              </div>
            </Link>
            <p className="text-sm text-muted max-w-sm leading-relaxed">
              An open student developer community fostering peer learning, workshops, technical
              talks, and collaborative software projects at Aditya University.
            </p>
            <div className="flex items-center gap-1.5 pt-1" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC04]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#34A853]" />
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">Community</h3>
            <ul className="space-y-2.5 text-sm text-muted">
              <li>
                <Link href="/about" className="hover:text-ink transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/team" className="hover:text-ink transition-colors">
                  Our Team
                </Link>
              </li>
              <li>
                <Link href="/projects" className="hover:text-ink transition-colors">
                  Projects
                </Link>
              </li>
              <li>
                <Link href="/announcements" className="hover:text-ink transition-colors">
                  Announcements
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">Explore</h3>
            <ul className="space-y-2.5 text-sm text-muted">
              <li>
                <Link href="/events" className="hover:text-ink transition-colors">
                  Events
                </Link>
              </li>
              <li>
                <Link href="/articles" className="hover:text-ink transition-colors">
                  Articles
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-ink transition-colors">
                  Contact
                </Link>
              </li>
              <li>
                <a
                  href="mailto:gdgaus.support@gmail.com"
                  className="hover:text-ink transition-colors break-all"
                >
                  gdgaus.support@gmail.com
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">Organizers</h3>
            <p className="text-sm text-muted">
              Manage events, registrations, articles, projects, and team profiles.
            </p>
            <div className="pt-1">
              <GlassLinkButton
                href="/admin/login"
                size="sm"
                material="tinted"
                iconName="arrow-right"
                className="bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1e2d4a] dark:text-[#8AB4F8]"
              >
                Admin Dashboard
              </GlassLinkButton>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted">
          <p>© {year} Google Developer Groups on Campus — Aditya University.</p>
          <div className="flex flex-wrap items-center gap-4">
            <TotalVisitorsCounter />
            <Link href="/privacy" className="hover:text-ink transition-colors">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-ink transition-colors">
              Terms
            </Link>
            <span>Free, open, student-led developer community.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
