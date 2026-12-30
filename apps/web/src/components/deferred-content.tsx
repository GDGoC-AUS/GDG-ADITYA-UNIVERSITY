'use client';

import Link from 'next/link';
import StatusMark from '@/components/react-bits/StatusMark';

export function DeferredContent({
  eyebrow,
  title,
  description,
  requirement,
  href = '/'
}: {
  eyebrow: string;
  title: string;
  description: string;
  requirement: string;
  href?: string;
}) {
  return (
    <main className="deferred-page">
      <p className="eyebrow">
        <span className="signal-dot" /> {eyebrow}
      </p>
      <h1>{title}</h1>
      <p className="deferred-page__lede">{description}</p>
      <div className="deferred-page__notice" role="status">
        <StatusMark
          status="pending"
          color="#4285f4"
          size={18}
          label="Waiting for public content API on this branch"
        />
        <span>{requirement}</span>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link className="button button--ink" href={href}>
          Return to chapter <span aria-hidden="true">↗</span>
        </Link>
        <Link className="button button--outline" href="/events">
          Browse live events
        </Link>
      </div>
    </main>
  );
}

export function AdminDeferredPage({
  title,
  requirement
}: {
  title: string;
  requirement: string;
}) {
  return (
    <main className="admin-deferred">
      <p className="eyebrow">Admin workspace</p>
      <h1>{title}</h1>
      <p>
        This route is preserved from the historical workspace. No records are fabricated while the
        current backend branch does not expose the required endpoint.
      </p>
      <div className="deferred-page__notice" role="status">
        <StatusMark
          status="pending"
          color="#fbbc04"
          size={18}
          label="Not connected to a current API"
        />
        <span>{requirement}</span>
      </div>
    </main>
  );
}
