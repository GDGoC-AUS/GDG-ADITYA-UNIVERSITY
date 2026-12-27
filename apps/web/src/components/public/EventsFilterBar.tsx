'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { Search, X } from 'lucide-react';

const CATEGORIES = [
  { value: '', label: 'All' },
  { value: 'Workshop', label: 'Workshop' },
  { value: 'Tech Talk', label: 'Tech Talk' },
  { value: 'Hackathon', label: 'Hackathon' },
  { value: 'Study Jam', label: 'Study Jam' },
  { value: 'Meetup', label: 'Meetup' }
] as const;

export function EventsFilterBar({
  view,
  activeType,
  searchQuery
}: {
  view: 'upcoming' | 'past';
  activeType: string;
  searchQuery: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(searchQuery);

  const buildUrl = (nextView: 'upcoming' | 'past', nextType: string, nextQ: string) => {
    const sp = new URLSearchParams();
    sp.set('view', nextView);
    if (nextType) sp.set('type', nextType);
    if (nextQ.trim()) sp.set('q', nextQ.trim());
    return `/events?${sp.toString()}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(buildUrl(view, activeType, query));
  };

  return (
    <div className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-4">
      {/* Row 1: Upcoming/Past segmented switch + solid search form */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Event timeframe"
          className="inline-flex items-center p-1 rounded-xl bg-surface-muted border border-line self-start"
        >
          {(['upcoming', 'past'] as const).map((option) => {
            const active = view === option;
            return (
              <button
                key={option}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  if (!active) router.push(buildUrl(option, activeType, query));
                }}
                className={
                  active
                    ? 'relative px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer'
                    : 'relative px-4 py-2 rounded-lg text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer'
                }
              >
                {active && (
                  <motion.span
                    layoutId="events-timeframe-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[#141517] dark:bg-[#4285F4] -z-10"
                  />
                )}
                {option === 'upcoming' ? 'Upcoming' : 'Past Events'}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search workshops, talks..."
              aria-label="Search events"
              className="w-full h-10 pl-10 pr-3 rounded-xl bg-surface-muted text-sm text-ink placeholder:text-muted border border-line focus:outline-none focus:ring-2 focus:ring-[#4285F4] focus:border-[#4285F4]"
            />
          </div>
          <button
            type="submit"
            className="h-10 px-4 rounded-xl bg-[#4285F4] hover:bg-[#1a73e8] text-white text-xs font-semibold shrink-0 transition-colors cursor-pointer"
          >
            Search
          </button>
          {searchQuery && (
            <Link
              href={buildUrl(view, activeType, '')}
              onClick={() => setQuery('')}
              aria-label="Clear search"
              title="Clear search"
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-surface-muted text-ink border border-line hover:border-ink/40 shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </Link>
          )}
        </form>
      </div>

      {/* Row 2: Solid category pills */}
      <div
        role="navigation"
        aria-label="Event categories"
        className="flex flex-wrap items-center gap-2 pt-3 border-t border-line"
      >
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted mr-1">
          Filter:
        </span>
        {CATEGORIES.map((cat) => {
          const selected = activeType === cat.value;
          return (
            <Link
              key={cat.label}
              href={buildUrl(view, cat.value, query)}
              aria-current={selected ? 'true' : undefined}
              className={
                selected
                  ? 'px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#4285F4] text-white border border-[#4285F4] transition-colors'
                  : 'px-3.5 py-1.5 rounded-lg text-xs font-medium bg-surface-muted text-muted hover:text-ink border border-line hover:border-ink/40 transition-colors'
              }
            >
              {cat.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
