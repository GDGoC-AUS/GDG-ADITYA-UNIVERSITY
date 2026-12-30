import { AdminDeferredPage } from '@/components/deferred-content';
export default function AdminOperationsPage() {
  return (
    <AdminDeferredPage
      title="Operations"
      requirement="Requires global dashboard operations and email delivery log endpoints (/dashboard/email-logs). Event check-in, registrations, and payments are active inside each event workspace."
    />
  );
}
