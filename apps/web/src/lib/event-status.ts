/** Match the existing API lifecycle; registration cannot be reopened after closing. */
export function registrationTransition(
  status: string
): 'REGISTRATION_OPEN' | 'REGISTRATION_CLOSED' | null {
  if (status === 'PUBLISHED') return 'REGISTRATION_OPEN';
  if (status === 'REGISTRATION_OPEN') return 'REGISTRATION_CLOSED';
  return null;
}

/** Explicit lifecycle actions, kept separate from the registration toggle. */
export function lifecycleActions(status: string): { status: string; label: string }[] {
  const actions: { status: string; label: string }[] = [];
  if (status === 'DRAFT') actions.push({ status: 'PUBLISHED', label: 'Publish' });
  if (status === 'REGISTRATION_OPEN' || status === 'REGISTRATION_CLOSED') {
    actions.push({ status: 'ONGOING', label: 'Start event' });
  }
  if (status === 'ONGOING') actions.push({ status: 'COMPLETED', label: 'Complete' });
  if (
    ['DRAFT', 'PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING'].includes(status)
  ) {
    actions.push({ status: 'CANCELLED', label: 'Cancel event' });
  }
  return actions;
}
