const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export type ApiEvent = {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string | null;
  description?: string | null;
  eventType: string;
  status: string;
  mode: 'ONLINE' | 'OFFLINE' | 'HYBRID';
  capacity?: number | null;
  capacityType?: 'PARTICIPANTS' | 'TEAMS';
  registrationOpenAt?: string | null;
  registrationCloseAt?: string | null;
  fee?: string | number | null;
  coverImage?: string | null;
  minTeamSize?: number | null;
  maxTeamSize?: number | null;
  venue?: {
    name: string;
    address?: string | null;
    building?: string | null;
    room?: string | null;
    floor?: string | null;
    mapsUrl?: string | null;
  } | null;
  links?: { id: string; label: string; url: string }[];
  eventSpeakers?: {
    id: string;
    topic?: string | null;
    speaker: { name: string; photo?: string | null; designation?: string | null };
  }[];
  _count?: { registrations?: number; teams?: number };
};

export type RegistrationAnswer = { fieldId: string; value?: string };
export type RegistrationField = {
  id: string;
  label: string;
  fieldType: 'TEXT' | 'NUMBER' | 'DROPDOWN' | 'CHECKBOX' | 'RADIO' | 'FILE_UPLOAD';
  placeholder?: string | null;
  helpText?: string | null;
  isRequired: boolean;
  options?: string[] | null;
  validationRules?: { min?: number; max?: number; pattern?: string } | null;
};

export function getSessionToken(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem('sessionToken') || localStorage.getItem('token') || '';
}

export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

async function parseError(response: Response, fallback: string): Promise<Error> {
  const body = await response.json().catch(() => ({}));
  const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
  const error = new Error(message || fallback) as Error & {
    code?: string;
    checkIn?: { scannedAt?: string; scannedBy?: { name?: string } };
    ticketNumber?: string;
  };
  error.code = body.code;
  error.checkIn = body.checkIn;
  error.ticketNumber = body.ticketNumber;
  return error;
}

export async function apiJson<T>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
  if (!response.ok) throw await parseError(response, 'Request failed');
  return response.json() as Promise<T>;
}

export async function fetchEvents(params?: {
  search?: string;
  eventType?: string;
  mode?: string;
  status?: string;
  upcoming?: boolean;
  page?: number;
  limit?: number;
}): Promise<{ events: ApiEvent[]; pagination: { page: number; pages: number } }> {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== '') searchParams.set(key, String(value));
  }
  const suffix = searchParams.toString() ? `?${searchParams.toString()}` : '';
  const response = await fetch(apiUrl(`/api/v1/events${suffix}`), { cache: 'no-store' });
  if (!response.ok) throw await parseError(response, 'Failed to fetch events');
  return response.json();
}

export async function fetchEventBySlug(slug: string): Promise<ApiEvent> {
  const response = await fetch(apiUrl(`/api/v1/events/slug/${encodeURIComponent(slug)}`), {
    cache: 'no-store'
  });
  if (!response.ok) throw await parseError(response, 'Event not found');
  return response.json();
}

export async function fetchManagementEvents(token: string): Promise<ApiEvent[]> {
  return apiJson<ApiEvent[]>('/api/v1/events/management', token);
}

export async function fetchVenues(): Promise<{ id: string; name: string; address?: string }[]> {
  const response = await fetch(apiUrl('/api/v1/venues'), { cache: 'no-store' });
  if (!response.ok) throw await parseError(response, 'Failed to fetch venues');
  return response.json();
}

export async function fetchManagementEvent(id: string, token: string): Promise<ApiEvent> {
  return apiJson<ApiEvent>(`/api/v1/events/${id}`, token);
}

export async function createEvent(data: Record<string, unknown>, token: string): Promise<ApiEvent> {
  return apiJson<ApiEvent>('/api/v1/events', token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function updateEvent(
  id: string,
  data: Record<string, unknown>,
  token: string
): Promise<ApiEvent> {
  return apiJson<ApiEvent>(`/api/v1/events/${id}`, token, {
    method: 'PATCH',
    body: JSON.stringify(data)
  });
}

export async function createEventImageUpload(
  eventId: string,
  file: File,
  token: string
): Promise<{ path: string; signedUrl: string }> {
  return apiJson(`/api/v1/events/${eventId}/cover/upload-url`, token, {
    method: 'POST',
    body: JSON.stringify({ name: file.name, type: file.type, size: file.size })
  });
}

export async function finalizeEventCover(eventId: string, storagePath: string, token: string) {
  return apiJson(`/api/v1/events/${eventId}/cover`, token, {
    method: 'PATCH',
    body: JSON.stringify({ storagePath })
  });
}

export async function updateEventStatus(
  id: string,
  status: string,
  token: string
): Promise<ApiEvent> {
  return apiJson<ApiEvent>(`/api/v1/events/${id}/status`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  });
}

export async function archiveEvent(id: string, token: string): Promise<ApiEvent> {
  return apiJson<ApiEvent>(`/api/v1/events/${id}`, token, { method: 'DELETE' });
}

export async function fetchRegistrationForm(eventId: string): Promise<{
  id: string;
  title: string;
  description?: string | null;
  fields: RegistrationField[];
} | null> {
  const response = await fetch(apiUrl(`/api/v1/registrations/forms/event/${eventId}`), {
    cache: 'no-store'
  });
  if (response.status === 404) return null;
  if (!response.ok) throw await parseError(response, 'Failed to fetch registration form');
  return response.json();
}

export async function createRegistration(
  data: { eventId: string; teamId?: string; answers: RegistrationAnswer[] },
  token: string
) {
  return apiJson('/api/v1/registrations', token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function cancelRegistration(registrationId: string, token: string) {
  return apiJson(`/api/v1/registrations/${registrationId}/cancel`, token, { method: 'PATCH' });
}

export async function uploadRegistrationFile(
  registrationId: string,
  fieldId: string,
  file: File,
  token: string
) {
  const upload = await apiJson<{ signedUrl: string; path: string }>(
    `/api/v1/registrations/${registrationId}/files/upload-url`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ fieldId, name: file.name, type: file.type, size: file.size })
    }
  );
  const stored = await fetch(upload.signedUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file
  });
  if (!stored.ok) throw new Error('File upload failed');
  return apiJson(`/api/v1/registrations/${registrationId}/files`, token, {
    method: 'POST',
    body: JSON.stringify({
      fieldId,
      storagePath: upload.path,
      originalFilename: file.name,
      mimeType: file.type,
      fileSize: file.size
    })
  });
}

export async function fetchMyRegistrations(token: string) {
  return apiJson('/api/v1/registrations/my-registrations', token);
}

export async function fetchMyTeams(token: string) {
  return apiJson('/api/v1/teams/my-teams', token);
}

export async function fetchTeamInvitations(token: string) {
  return apiJson('/api/v1/teams/invitations', token);
}

export async function respondToTeamInvitation(
  invitationId: string,
  accept: boolean,
  token: string
) {
  return apiJson(`/api/v1/teams/invitations/${invitationId}/respond`, token, {
    method: 'PATCH',
    body: JSON.stringify({ accept: String(accept) })
  });
}

export async function createTeam(
  data: { eventId: string; name: string; description?: string },
  token: string
) {
  return apiJson('/api/v1/teams', token, { method: 'POST', body: JSON.stringify(data) });
}

export async function inviteTeamMember(data: { teamId: string; email: string }, token: string) {
  return apiJson('/api/v1/teams/invite', token, {
    method: 'POST',
    body: JSON.stringify({ teamId: data.teamId, recipientEmail: data.email })
  });
}

export async function leaveTeam(teamId: string, token: string) {
  return apiJson(`/api/v1/teams/${teamId}/leave`, token, { method: 'DELETE' });
}

export async function removeTeamMember(teamId: string, memberUserId: string, token: string) {
  return apiJson(`/api/v1/teams/${teamId}/members/${memberUserId}`, token, { method: 'DELETE' });
}

export async function saveRegistrationForm(
  eventId: string,
  form: { title?: string; description?: string; fields: Omit<RegistrationField, 'id'>[] },
  token: string
) {
  try {
    return await apiJson(`/api/v1/registrations/forms/event/${eventId}`, token, {
      method: 'PATCH',
      body: JSON.stringify(form)
    });
  } catch (error) {
    if ((error as Error).message.toLowerCase().includes('not found')) {
      return apiJson('/api/v1/registrations/forms', token, {
        method: 'POST',
        body: JSON.stringify({ eventId, ...form })
      });
    }
    throw error;
  }
}

export async function fetchEventRegistrations(eventId: string, token: string) {
  return apiJson(`/api/v1/registrations/event/${eventId}`, token);
}

export async function fetchEventTeams(eventId: string, token: string) {
  return apiJson(`/api/v1/teams/event/${eventId}`, token);
}

export async function downloadRegistrationExport(
  eventId: string,
  format: '' | 'xlsx' | 'pdf',
  token: string
): Promise<Blob> {
  const response = await fetch(
    apiUrl(`/api/v1/registrations/event/${eventId}/export${format ? `/${format}` : ''}`),
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!response.ok) throw await parseError(response, 'Unable to download export');
  return response.blob();
}

// Phase 7: Payments & Ticketing
export type ApiPayment = {
  id: string;
  amount: number | string;
  currency: string;
  status: 'CREATED' | 'PAYMENT_PENDING' | 'SUCCESS' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED';
  gateway: string;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  paidAt?: string | null;
  createdAt: string;
  user?: { id: string; name: string; email: string; phone?: string | null };
  registration?: { id: string; registrationNumber?: string | null; status: string };
};

export type ApiTicket = {
  id: string;
  ticketNumber: string;
  status: 'ACTIVE' | 'USED' | 'CANCELLED' | 'EXPIRED';
  issuedAt: string;
  registration?: {
    id: string;
    registrationNumber?: string | null;
    status: string;
    event?: {
      id: string;
      title: string;
      slug: string;
      mode: string;
      venue?: { name: string; address?: string | null } | null;
    };
  };
};

export async function createPaymentOrder(
  registrationId: string,
  token: string,
  idempotencyKey?: string
) {
  return apiJson('/api/v1/payments/create-order', token, {
    method: 'POST',
    body: JSON.stringify({ registrationId, idempotencyKey })
  });
}

export async function verifyPayment(
  orderId: string,
  token: string,
  paymentId?: string,
  signature?: string
) {
  return apiJson('/api/v1/payments/verify', token, {
    method: 'POST',
    body: JSON.stringify({ orderId, paymentId, signature })
  });
}

export async function fetchEventPayments(eventId: string, token: string) {
  return apiJson(`/api/v1/payments/event/${eventId}`, token);
}

export async function refundPayment(paymentId: string, reason: string, token: string) {
  return apiJson(`/api/v1/payments/${paymentId}/refund`, token, {
    method: 'POST',
    body: JSON.stringify({ reason })
  });
}

export async function fetchMyTickets(token: string) {
  return apiJson('/api/v1/tickets/my-tickets', token);
}

export async function fetchRegistrationTicket(registrationId: string, token: string) {
  return apiJson(`/api/v1/tickets/registration/${registrationId}`, token);
}

export async function fetchTicketById(ticketId: string, token: string) {
  return apiJson(`/api/v1/tickets/${ticketId}`, token);
}

export async function validateCheckInTicket(
  eventId: string,
  data: { qrToken?: string; ticketNumber?: string },
  token: string
) {
  return apiJson(`/api/v1/events/${eventId}/checkin/validate`, token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function scanCheckInTicket(
  eventId: string,
  data: { qrToken?: string; ticketNumber?: string; deviceInfo?: string; sessionInfo?: string },
  token: string
) {
  return apiJson(`/api/v1/events/${eventId}/checkin/scan`, token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function manualCheckInTicket(
  eventId: string,
  data: {
    ticketId?: string;
    registrationId?: string;
    ticketNumber?: string;
    reason?: string;
    deviceInfo?: string;
    sessionInfo?: string;
  },
  token: string
) {
  return apiJson(`/api/v1/events/${eventId}/checkin/manual`, token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function fetchCheckInStats(eventId: string, token: string) {
  return apiJson(`/api/v1/events/${eventId}/checkin/stats`, token);
}

export async function fetchCheckInAttendees(
  eventId: string,
  params: { search?: string; status?: string; page?: number; limit?: number },
  token: string
) {
  const query = new URLSearchParams();
  if (params.search) query.set('search', params.search);
  if (params.status && params.status !== 'ALL') query.set('status', params.status);
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));

  const qs = query.toString();
  return apiJson(`/api/v1/events/${eventId}/checkin/attendees${qs ? `?${qs}` : ''}`, token);
}

export async function fetchCheckInRecent(eventId: string, limit: number, token: string) {
  return apiJson(`/api/v1/events/${eventId}/checkin/recent?limit=${limit || 20}`, token);
}

export { API_URL };
