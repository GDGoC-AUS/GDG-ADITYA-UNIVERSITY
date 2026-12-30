import { AdminDeferredPage } from '@/components/deferred-content';
export default function AdminProjectsPage() {
  return (
    <AdminDeferredPage
      title="Projects"
      requirement="Requires authenticated project management endpoints on the backend branch (not present on feat/premium-login-ui)."
    />
  );
}
