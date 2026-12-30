import { AdminDeferredPage } from '@/components/deferred-content';
export default function AdminSettingsPage() {
  return (
    <AdminDeferredPage
      title="Settings"
      requirement="Requires authenticated site settings endpoints (/settings/admin) to manage collage photos, chapter profile, and FAQs."
    />
  );
}
