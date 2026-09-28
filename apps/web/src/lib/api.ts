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

/**
 * Store the session token in both localStorage and a cookie so that
 * server-side middleware/components can access it.
 */
export function storeSessionToken(token: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('sessionToken', token);
  // Set as a cookie with a 30-day expiry so middleware can read it
  document.cookie = `sessionToken=${encodeURIComponent(token)}; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Lax`;
}

/**
 * Clear the session token from both localStorage and the cookie.
 */
export function clearSessionToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('sessionToken');
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  document.cookie = 'sessionToken=; path=/; max-age=0';
  document.cookie = 'token=; path=/; max-age=0';
}

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (typeof window === 'undefined') {
    // Server-side: call the NestJS backend directly (bypasses Next.js rewrite)
    const serverBaseUrl =
      process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    return `${serverBaseUrl.replace(/\/$/, '')}${cleanPath}`;
  }

  // Client-side: use relative paths so requests go through Next.js rewrite proxy
  // This avoids cross-origin issues and keeps the proxy architecture clean
  return cleanPath;
}

export async function safeParseJson<T = any>(response: Response): Promise<T | null> {
  try {
    const contentType = response.headers.get('content-type') || '';
    const text = await response.text();
    if (!text || contentType.includes('text/html') || text.trim().startsWith('<')) {
      return null;
    }
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function parseError(response: Response, fallback: string): Promise<Error> {
  const body = (await safeParseJson(response)) || {};
  const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
  const error = new Error(
    message || `${fallback} (${response.status} ${response.statusText})`.trim()
  ) as Error & {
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
  const data = await safeParseJson<T>(response);
  if (data === null) {
    throw new Error(
      `Invalid JSON response from server (${response.status} ${response.statusText})`
    );
  }
  return data;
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
  const response = await fetch(apiUrl(`/api/events${suffix}`), { cache: 'no-store' });
  if (!response.ok) throw await parseError(response, 'Failed to fetch events');
  const data = await safeParseJson<{
    events: ApiEvent[];
    pagination: { page: number; pages: number };
  }>(response);
  if (!data) throw new Error('Invalid response from events API');
  return data;
}

export async function fetchEventBySlug(slug: string): Promise<ApiEvent> {
  const response = await fetch(apiUrl(`/api/events/slug/${encodeURIComponent(slug)}`), {
    cache: 'no-store'
  });
  if (!response.ok) throw await parseError(response, 'Event not found');
  const data = await safeParseJson<ApiEvent>(response);
  if (!data) throw new Error('Invalid response from events API');
  return data;
}

export async function fetchManagementEvents(token: string): Promise<ApiEvent[]> {
  return apiJson<ApiEvent[]>('/api/events/management', token);
}

export type ApiGalleryImage = {
  id: string;
  imageUrl: string;
  thumbnailUrl?: string | null;
  title: string;
  eventTitle: string;
  eventSlug: string;
  eventType: string;
  caption?: string | null;
  date?: string;
};

export async function fetchGalleryImages(): Promise<ApiGalleryImage[]> {
  const response = await fetch(apiUrl('/api/events/gallery'), { cache: 'no-store' });
  if (!response.ok) return [];
  const data = await safeParseJson<ApiGalleryImage[]>(response);
  return data || [];
}

export async function fetchVenues(): Promise<{ id: string; name: string; address?: string }[]> {
  const response = await fetch(apiUrl('/api/venues'), { cache: 'no-store' });
  if (!response.ok) throw await parseError(response, 'Failed to fetch venues');
  const data = await safeParseJson<{ id: string; name: string; address?: string }[]>(response);
  return data || [];
}

export async function fetchManagementEvent(id: string, token: string): Promise<ApiEvent> {
  return apiJson<ApiEvent>(`/api/events/${id}`, token);
}

export async function createEvent(data: Record<string, unknown>, token: string): Promise<ApiEvent> {
  return apiJson<ApiEvent>('/api/events', token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function updateEvent(
  id: string,
  data: Record<string, unknown>,
  token: string
): Promise<ApiEvent> {
  return apiJson<ApiEvent>(`/api/events/${id}`, token, {
    method: 'PATCH',
    body: JSON.stringify(data)
  });
}

export async function createEventImageUpload(
  eventId: string,
  file: File,
  token: string
): Promise<{ path: string; signedUrl: string }> {
  return apiJson(`/api/events/${eventId}/cover/upload-url`, token, {
    method: 'POST',
    body: JSON.stringify({ name: file.name, type: file.type, size: file.size })
  });
}

export async function finalizeEventCover(eventId: string, storagePath: string, token: string) {
  return apiJson(`/api/events/${eventId}/cover`, token, {
    method: 'PATCH',
    body: JSON.stringify({ storagePath })
  });
}

export async function updateEventStatus(
  id: string,
  status: string,
  token: string
): Promise<ApiEvent> {
  return apiJson<ApiEvent>(`/api/events/${id}/status`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  });
}

export async function archiveEvent(id: string, token: string): Promise<ApiEvent> {
  return apiJson<ApiEvent>(`/api/events/${id}`, token, { method: 'DELETE' });
}

export async function fetchRegistrationForm(eventId: string): Promise<{
  id: string;
  title: string;
  description?: string | null;
  fields: RegistrationField[];
} | null> {
  const response = await fetch(apiUrl(`/api/registrations/forms/event/${eventId}`), {
    cache: 'no-store'
  });
  if (response.status === 404) return null;
  if (!response.ok) throw await parseError(response, 'Failed to fetch registration form');
  return safeParseJson(response);
}

export async function createRegistration(
  data: { eventId: string; teamId?: string; answers: RegistrationAnswer[] },
  token: string
) {
  return apiJson('/api/registrations', token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function cancelRegistration(registrationId: string, token: string) {
  return apiJson(`/api/registrations/${registrationId}/cancel`, token, { method: 'PATCH' });
}

export async function uploadRegistrationFile(
  registrationId: string,
  fieldId: string,
  file: File,
  token: string
) {
  const upload = await apiJson<{ signedUrl: string; path: string }>(
    `/api/registrations/${registrationId}/files/upload-url`,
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
  return apiJson(`/api/registrations/${registrationId}/files`, token, {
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
  return apiJson('/api/registrations/my-registrations', token);
}

export async function fetchMyTeams(token: string) {
  return apiJson('/api/teams/my-teams', token);
}

export async function fetchTeamInvitations(token: string) {
  return apiJson('/api/teams/invitations', token);
}

export async function respondToTeamInvitation(
  invitationId: string,
  accept: boolean,
  token: string
) {
  return apiJson(`/api/teams/invitations/${invitationId}/respond`, token, {
    method: 'PATCH',
    body: JSON.stringify({ accept: String(accept) })
  });
}

export async function createTeam(
  data: { eventId: string; name: string; description?: string },
  token: string
) {
  return apiJson('/api/teams', token, { method: 'POST', body: JSON.stringify(data) });
}

export async function inviteTeamMember(data: { teamId: string; email: string }, token: string) {
  return apiJson('/api/teams/invite', token, {
    method: 'POST',
    body: JSON.stringify({ teamId: data.teamId, recipientEmail: data.email })
  });
}

export async function leaveTeam(teamId: string, token: string) {
  return apiJson(`/api/teams/${teamId}/leave`, token, { method: 'DELETE' });
}

export async function removeTeamMember(teamId: string, memberUserId: string, token: string) {
  return apiJson(`/api/teams/${teamId}/members/${memberUserId}`, token, { method: 'DELETE' });
}

export async function saveRegistrationForm(
  eventId: string,
  form: { title?: string; description?: string; fields: Omit<RegistrationField, 'id'>[] },
  token: string
) {
  try {
    return await apiJson(`/api/registrations/forms/event/${eventId}`, token, {
      method: 'PATCH',
      body: JSON.stringify(form)
    });
  } catch (error) {
    if ((error as Error).message.toLowerCase().includes('not found')) {
      return apiJson('/api/registrations/forms', token, {
        method: 'POST',
        body: JSON.stringify({ eventId, ...form })
      });
    }
    throw error;
  }
}

export async function fetchEventRegistrations(eventId: string, token: string) {
  return apiJson(`/api/registrations/event/${eventId}`, token);
}

export async function fetchEventTeams(eventId: string, token: string) {
  return apiJson(`/api/teams/event/${eventId}`, token);
}

export async function downloadRegistrationExport(
  eventId: string,
  format: '' | 'xlsx' | 'pdf',
  token: string
): Promise<Blob> {
  const response = await fetch(
    apiUrl(`/api/registrations/event/${eventId}/export${format ? `/${format}` : ''}`),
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
  return apiJson('/api/payments/create-order', token, {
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
  return apiJson('/api/payments/verify', token, {
    method: 'POST',
    body: JSON.stringify({ orderId, paymentId, signature })
  });
}

export async function fetchEventPayments(eventId: string, token: string) {
  return apiJson(`/api/payments/event/${eventId}`, token);
}

export async function refundPayment(paymentId: string, reason: string, token: string) {
  return apiJson(`/api/payments/${paymentId}/refund`, token, {
    method: 'POST',
    body: JSON.stringify({ reason })
  });
}

export async function fetchMyTickets(token: string) {
  return apiJson('/api/tickets/my-tickets', token);
}

export async function fetchRegistrationTicket(registrationId: string, token: string) {
  return apiJson(`/api/tickets/registration/${registrationId}`, token);
}

export async function fetchTicketById(ticketId: string, token: string) {
  return apiJson(`/api/tickets/${ticketId}`, token);
}

export async function validateCheckInTicket(
  eventId: string,
  data: { qrToken?: string; ticketNumber?: string },
  token: string
) {
  return apiJson(`/api/events/${eventId}/checkin/validate`, token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function scanCheckInTicket(
  eventId: string,
  data: { qrToken?: string; ticketNumber?: string; deviceInfo?: string; sessionInfo?: string },
  token: string
) {
  return apiJson(`/api/events/${eventId}/checkin/scan`, token, {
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
  return apiJson(`/api/events/${eventId}/checkin/manual`, token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function fetchCheckInStats(eventId: string, token: string) {
  return apiJson(`/api/events/${eventId}/checkin/stats`, token);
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
  return apiJson(`/api/events/${eventId}/checkin/attendees${qs ? `?${qs}` : ''}`, token);
}

export async function fetchCheckInRecent(eventId: string, limit: number, token: string) {
  return apiJson(`/api/events/${eventId}/checkin/recent?limit=${limit || 20}`, token);
}

export async function fetchMyCertificates(token: string) {
  return apiJson('/api/certificates/my-certificates', token);
}

export type ApiOrganizer = {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'ORGANIZER' | 'PARTICIPANT';
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
};

export async function fetchOrganizers(token: string): Promise<ApiOrganizer[]> {
  return apiJson<ApiOrganizer[]>('/api/auth/admin/organizers', token);
}

export async function addOrganizer(
  data: { email: string; name?: string },
  token: string
): Promise<ApiOrganizer> {
  return apiJson<ApiOrganizer>('/api/auth/admin/organizers', token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function removeOrganizer(
  userId: string,
  token: string
): Promise<{ message: string }> {
  return apiJson<{ message: string }>(`/api/auth/admin/organizers/${userId}`, token, {
    method: 'DELETE'
  });
}

export async function signupParticipant(data: {
  email: string;
  password: string;
  name: string;
}): Promise<{ sessionToken?: string; user?: any; requiresOtp: boolean }> {
  const response = await fetch(apiUrl('/api/auth/signup'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!response.ok) throw await parseError(response, 'Sign up failed');
  const result = await safeParseJson<{ sessionToken?: string; user?: any; requiresOtp: boolean }>(response);
  if (!result) throw new Error('Invalid response from server');
  return result;
}

export type ApiAdmin = {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN';
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
};

export async function fetchAdmins(token: string): Promise<ApiAdmin[]> {
  return apiJson<ApiAdmin[]>('/api/auth/admin/admins', token);
}

export async function addAdmin(
  data: { email: string; password: string; name: string },
  token: string
): Promise<ApiAdmin> {
  return apiJson<ApiAdmin>('/api/auth/admin/admins', token, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function removeAdmin(
  adminId: string,
  token: string
): Promise<{ message: string }> {
  return apiJson<{ message: string }>(`/api/auth/admin/admins/${adminId}`, token, {
    method: 'DELETE'
  });
}

export async function logout(isManagement = false): Promise<void> {
  const token = getSessionToken();
  if (token) {
    try {
      await fetch(apiUrl('/api/auth/logout'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
    } catch {
      // Ignore network errors during logout
    }
  }
  clearSessionToken();
  if (typeof window !== 'undefined') {
    try {
      const { createClient } = await import('@/utils/supabase/client');
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore Supabase signout error
    }
    window.location.href = isManagement ? '/admin/login' : '/login';
  }
}

export { API_URL };
