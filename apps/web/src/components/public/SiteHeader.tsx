'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem
} from '@/components/liquid-glass';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { GdgLogo } from './GdgLogo';

const NAV_ITEMS = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Events', href: '/events' },
  { label: 'Articles', href: '/articles' },
  { label: 'Contact', href: '/contact' }
];

const MORE_ITEMS = [
  { label: 'Team', href: '/team' },
  { label: 'Projects', href: '/projects' },
  { label: 'Announcements', href: '/announcements' }
];

export function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <header
      className={
        overlay
          ? 'absolute top-0 left-0 right-0 z-40'
          : 'sticky top-0 z-40 gdg-header-rail backdrop-blur-md border-b border-line'
      }
    >
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-14 h-20 flex items-center justify-between gap-4">
        {/* Minimal top-left GDG chapter logo pill */}
        <GlassButton
          asChild
          size="md"
          material="tinted"
          pull={false}
          className="bg-surface/95 text-ink dark:bg-surface-elevated/95 px-3.5 border border-line/80 shadow-[0_2px_10px_rgba(15,23,42,0.05)]"
        >
          <Link href="/" aria-label="GDG on Campus — Aditya University Home">
            <GdgLogo className="w-8 h-5" />
            <span className="hidden sm:inline text-[13px] font-semibold text-ink tracking-tight pr-0.5">
              GDG <span className="text-muted font-medium">AU</span>
            </span>
          </Link>
        </GlassButton>

        {/* Top-right floating Liquid Glass pill navigation + Theme toggle */}
        <div className="hidden md:flex items-center gap-2.5">
          <nav aria-label="Primary navigation">
            <GlassButtonGroup
              aria-label="Primary navigation"
              size="md"
              material="tinted"
              className="bg-[#eef1f6]/95 dark:bg-[#191d28]/95 text-ink border border-line/70 shadow-[0_4px_16px_rgba(15,23,42,0.06)]"
            >
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.href);
                return (
                  <GlassButtonGroupItem
                    key={item.href}
                    asChild
                    className={
                      active
                        ? 'bg-[#4285F4] text-white shadow-sm'
                        : 'text-ink/80 hover:text-ink'
                    }
                  >
                    <Link href={item.href} aria-current={active ? 'page' : undefined}>
                      {item.label}
                    </Link>
                  </GlassButtonGroupItem>
                );
              })}
            </GlassButtonGroup>
          </nav>

          <ThemeToggle size="md" />
        </div>

        {/* Mobile theme toggle + navigation button */}
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle size="md" />
          <GlassButton
            size="md"
            material="tinted"
            pull={false}
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="w-10 !px-0 bg-surface/95 text-ink dark:bg-surface-elevated/95 border border-line/80 shadow-sm"
          >
            {mobileOpen ? <X /> : <Menu />}
          </GlassButton>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden mx-5 mb-3 p-3 rounded-2xl bg-surface dark:bg-surface-elevated border border-line shadow-xl">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={
                    active
                      ? 'px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#4285F4] text-white'
                      : 'px-4 py-2.5 rounded-xl text-sm font-medium text-ink hover:bg-surface-muted'
                  }
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="h-px bg-line my-1.5" />
            <div className="flex flex-wrap gap-2 px-2 py-1 text-xs font-medium text-muted">
              {MORE_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="px-2.5 py-1 rounded-lg hover:bg-surface-muted hover:text-ink transition-colors"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
