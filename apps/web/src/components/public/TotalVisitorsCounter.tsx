'use client';

import React, { useEffect, useState } from 'react';
import { Users } from 'lucide-react';

let trackPromise: Promise<{ totalVisitors: number } | null> | null = null;

function trackOncePerPageLoad(): Promise<{ totalVisitors: number } | null> {
  if (trackPromise) return trackPromise;
  trackPromise = fetch('/api/v1/visitors/track', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store'
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const body = (await res.json().catch(() => null)) as { totalVisitors?: unknown } | null;
      if (body && typeof body.totalVisitors === 'number' && Number.isFinite(body.totalVisitors)) {
        return { totalVisitors: body.totalVisitors };
      }
      return null;
    })
    .catch(() => null);
  return trackPromise;
}

export function TotalVisitorsCounter() {
  const [totalVisitors, setTotalVisitors] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void trackOncePerPageLoad().then((data) => {
      if (!cancelled && data) {
        setTotalVisitors(data.totalVisitors);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-muted border border-line text-xs text-muted"
      aria-label="Total Visitors"
    >
      <Users className="w-3.5 h-3.5 text-[#4285F4] shrink-0" aria-hidden="true" />
      <span>Total Visitors:</span>
      <span className="font-mono font-semibold text-ink tabular-nums">
        {totalVisitors !== null ? totalVisitors.toLocaleString('en-IN') : '—'}
      </span>
    </div>
  );
}
