'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { GdgLogo } from './GdgLogo';

const NAV_ITEMS = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Events', href: '/events' },
  { label: 'Team', href: '/team' },
  { label: 'Projects', href: '/projects' },
  { label: 'Articles', href: '/articles' },
  { label: 'Contact', href: '/contact' }
];

const SECONDARY_ITEMS = [
  { label: 'Announcements', href: '/announcements' },
  { label: 'Organizer Portal', href: '/admin/login' }
];

export function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <header
      className={
        overlay
          ? 'sticky top-0 z-40 bg-surface border-b border-line'
          : 'sticky top-0 z-40 bg-surface border-b border-line'
      }
    >
      {/* Signature 4-color Google accent hairline */}
      <div className="h-[3px] w-full grid grid-cols-4" aria-hidden="true">
        <div className="bg-[#4285F4]" />
        <div className="bg-[#EA4335]" />
        <div className="bg-[#FBBC04]" />
        <div className="bg-[#34A853]" />
      </div>

      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 h-[68px] flex items-center justify-between gap-4">
        <Link
          href="/"
          aria-label="GDG on Campus — Aditya University Home"
          className="inline-flex items-center gap-3 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4] rounded-lg"
        >
          <span className="inline-flex items-center justify-center w-10 h-8 rounded-lg bg-surface-muted border border-line group-hover:border-ink/40 transition-colors">
            <GdgLogo className="w-7 h-4" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-[14px] font-bold tracking-tight text-ink">GDG on Campus</span>
            <span className="text-[11px] font-medium text-muted mt-0.5">Aditya University</span>
          </span>
        </Link>

        {/* Desktop navigation — solid surface, crisp Motion active underline */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={
                  active
                    ? 'relative px-3.5 py-2 text-[13px] font-semibold text-white rounded-lg'
                    : 'relative px-3.5 py-2 text-[13px] font-medium text-muted hover:text-ink rounded-lg transition-colors'
                }
              >
                {active && (
                  <motion.span
                    layoutId="gdg-nav-active"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-lg bg-[#141517] dark:bg-[#4285F4] -z-10"
                  />
                )}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <Link
            href="/events"
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#4285F4] hover:bg-[#1a73e8] text-white text-[13px] font-semibold transition-colors"
          >
            Join Events
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          <ThemeToggle size="md" />
        </div>

        {/* Mobile controls */}
        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle size="md" />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-surface text-ink border border-line hover:bg-surface-muted transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile slide-down drawer (solid surface, zero blur) */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="lg:hidden overflow-hidden border-t border-line bg-surface"
          >
            <div className="px-5 py-4 space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={
                      active
                        ? 'flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold bg-[#141517] dark:bg-[#4285F4] text-white'
                        : 'flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium text-ink hover:bg-surface-muted transition-colors'
                    }
                  >
                    <span>{item.label}</span>
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-[#FBBC04]" />}
                  </Link>
                );
              })}

              <div className="h-px bg-line my-3" />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {SECONDARY_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-surface-muted text-ink border border-line hover:border-ink/40 transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  href="/events"
                  onClick={() => setMobileOpen(false)}
                  className="ml-auto inline-flex items-center gap-1 px-4 py-2 rounded-lg text-xs font-semibold bg-[#4285F4] text-white"
                >
                  Join Events <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
