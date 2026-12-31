'use client';

import type { ReactNode } from 'react';

/** Page content inside the shared, authenticated admin layout. */
export function AdminShell({
  title,
  subtitle,
  actions,
  children
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="admin-management mx-auto w-full max-w-7xl p-5 sm:p-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight leading-tight mb-2">{title}</h1>
          {subtitle && <p className="text-sm text-muted mb-0">{subtitle}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}
