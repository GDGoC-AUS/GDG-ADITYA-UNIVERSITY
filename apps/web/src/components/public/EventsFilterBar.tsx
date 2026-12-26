'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { GlassButton, GlassTabs } from '@/components/liquid-glass';
import { GlassInput } from '@/components/liquid-glass/glass-input';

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
    <div className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none">
      {/* Row 1: 40px baseline controls — Upcoming/Past GlassTabs + single clean Search input */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <GlassTabs
          aria-label="Event timeframe"
          size="md"
          value={view}
          onValueChange={(next) => {
            if (next !== view) router.push(buildUrl(next, activeType, query));
          }}
          highlightClassName="bg-[#4285F4] text-white"
          className="bg-surface-muted dark:bg-[#1a1f2c] self-start"
          options={[
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'past', label: 'Past Events' }
          ]}
        />

        <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full md:w-auto">
          <div className="flex-1 md:w-72">
            <GlassInput
              type="search"
              size="md"
              clearable={false}
              material="tinted"
              start={<Search />}
              value={query}
              onValueChange={setQuery}
              placeholder="Search workshops, talks..."
              aria-label="Search events"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </div>
          <GlassButton
            type="submit"
            size="md"
            material="tinted"
            className="bg-[#1a73e8] text-white shrink-0"
          >
            Search
          </GlassButton>
          {searchQuery && (
            <GlassButton
              asChild
              size="md"
              material="tinted"
              aria-label="Clear search"
              title="Clear search"
              className="w-10 !px-0 bg-surface-muted text-ink border border-line shrink-0"
            >
              <Link
                href={buildUrl(view, activeType, '')}
                onClick={() => setQuery('')}
              >
                <X />
              </Link>
            </GlassButton>
          )}
        </form>
      </div>

      {/* Row 2: Distinct wrapping category filter pills */}
      <div
        role="navigation"
        aria-label="Event categories"
        className="flex flex-wrap items-center gap-2 pt-1 border-t border-line/70"
      >
        <span className="text-xs font-medium text-muted mr-1">Category:</span>
        {CATEGORIES.map((cat) => {
          const selected = activeType === cat.value;
          return (
            <Link
              key={cat.label}
              href={buildUrl(view, cat.value, query)}
              aria-current={selected ? 'true' : undefined}
              className={
                selected
                  ? 'px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#E8F0FE] text-[#174ea6] border border-[#4285F4]/30 dark:bg-[#1e325c] dark:text-[#8AB4F8] dark:border-[#4285F4]/40 transition-colors'
                  : 'px-3.5 py-1.5 rounded-full text-xs font-medium bg-surface-muted text-muted hover:text-ink border border-transparent hover:border-line transition-colors'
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
