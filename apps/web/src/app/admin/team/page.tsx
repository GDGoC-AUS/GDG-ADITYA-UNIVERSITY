import { AdminDeferredPage } from '@/components/deferred-content';
export default function AdminTeamPage() {
  return (
    <AdminDeferredPage
      title="Team directory"
      requirement="Requires chapter-member management endpoints (/team-members). Event-specific participant teams remain available inside each event workspace."
    />
  );
}
