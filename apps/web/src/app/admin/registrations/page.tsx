import Link from 'next/link';
import StatusMark from '@/components/react-bits/StatusMark';

export default function AdminRegistrationsPage() {
  return (
    <main className="admin-deferred">
      <p className="eyebrow">Admin workspace</p>
      <h1>Registrations</h1>
      <p>
        Global cross-event registration search requires <code>/registrations/admin</code>. Per-event
        registrations, teams, payments, and check-in desks are live inside each event workspace.
      </p>
      <div className="deferred-page__notice" role="status">
        <StatusMark
          status="done"
          doneColor="#34a853"
          size={18}
          label="Available per event"
        />
        <span>Open Events to view and export registrations for any published event.</span>
      </div>
      <Link className="button button--ink" href="/admin/events">
        Go to Events <span aria-hidden="true">↗</span>
      </Link>
    </main>
  );
}
