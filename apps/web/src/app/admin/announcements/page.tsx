import { AdminDeferredPage } from '@/components/deferred-content';
export default function AdminAnnouncementsPage() {
  return (
    <AdminDeferredPage
      title="Announcements"
      requirement="Current announcements endpoints are event-scoped under /events/:eventId/announcements. Manage event announcements from an event detail view until a global announcements endpoint is added."
    />
  );
}
