'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import GlideSelect from '@/components/react-bits/GlideSelect';

const TYPE_OPTIONS = [
  { value: '', label: 'All types' },
  { value: 'WORKSHOP', label: 'Workshop' },
  { value: 'HACKATHON', label: 'Hackathon' },
  { value: 'TALK', label: 'Tech talk' },
  { value: 'STUDY_JAM', label: 'Study jam' },
  { value: 'MEETUP', label: 'Meetup' }
];

const MODE_OPTIONS = [
  { value: '', label: 'All modes' },
  { value: 'OFFLINE', label: 'In person' },
  { value: 'ONLINE', label: 'Online' },
  { value: 'HYBRID', label: 'Hybrid' }
];

export function EventsFilterControls({
  initialSearch = '',
  initialType = '',
  initialMode = ''
}: {
  initialSearch?: string;
  initialType?: string;
  initialMode?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(initialSearch);

  function update(patch: { search?: string; type?: string; mode?: string }) {
    const sp = new URLSearchParams(searchParams.toString());
    if (patch.search !== undefined) {
      if (patch.search.trim()) sp.set('search', patch.search.trim());
      else sp.delete('search');
    }
    if (patch.type !== undefined) {
      if (patch.type) sp.set('type', patch.type);
      else sp.delete('type');
    }
    if (patch.mode !== undefined) {
      if (patch.mode) sp.set('mode', patch.mode);
      else sp.delete('mode');
    }
    sp.delete('page');
    const qs = sp.toString();
    router.push(qs ? `/events?${qs}` : '/events');
  }

  return (
    <div className="events-filter-bar" role="search" aria-label="Filter events">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          update({ search });
        }}
        className="events-filter-search"
      >
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search events by title…"
          aria-label="Search events"
        />
      </form>

      <div className="events-filter-selects">
        <GlideSelect
          options={TYPE_OPTIONS}
          value={initialType}
          onChange={(value) => update({ type: value })}
          placeholder="Event type"
          ariaLabel="Filter events by type"
          surfaceColor="#141821"
          highlightColor="#1f2937"
          textColor="#f3f4f6"
          accentColor="#ea4335"
          size="md"
        />
        <GlideSelect
          options={MODE_OPTIONS}
          value={initialMode}
          onChange={(value) => update({ mode: value })}
          placeholder="Mode"
          ariaLabel="Filter events by mode"
          surfaceColor="#141821"
          highlightColor="#1f2937"
          textColor="#f3f4f6"
          accentColor="#4285f4"
          size="md"
        />
      </div>
    </div>
  );
}
