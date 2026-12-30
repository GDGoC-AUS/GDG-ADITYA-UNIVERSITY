import { AdminDeferredPage } from '@/components/deferred-content';
export default function AdminUsersPage() {
  return (
    <AdminDeferredPage
      title="Admin users"
      requirement="Requires SUPER_ADMIN user management endpoints (/admin-users) on the backend branch."
    />
  );
}
