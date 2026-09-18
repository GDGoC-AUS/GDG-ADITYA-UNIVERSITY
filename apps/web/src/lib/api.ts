const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export async function fetchEvents(params?: {
  search?: string;
  eventType?: string;
  mode?: string;
  status?: string;
  upcoming?: boolean;
  page?: number;
  limit?: number;
}) {
  const searchParams = new URLSearchParams();
  if (params?.search) searchParams.append('search', params.search);
  if (params?.eventType) searchParams.append('eventType', params.eventType);
  if (params?.mode) searchParams.append('mode', params.mode);
  if (params?.status) searchParams.append('status', params.status);
  if (params?.upcoming) searchParams.append('upcoming', 'true');
  if (params?.page) searchParams.append('page', params.page.toString());
  if (params?.limit) searchParams.append('limit', params.limit.toString());

  const url = `${API_URL}/api/events${searchParams.toString() ? `?${searchParams}` : ''}`;
  const response = await fetch(url, { cache: 'no-store' });

  if (!response.ok) {
    throw new Error('Failed to fetch events');
  }

  return response.json();
}

export async function fetchEventBySlug(slug: string) {
  const response = await fetch(`${API_URL}/api/events/slug/${slug}`, { cache: 'no-store' });

  if (!response.ok) {
    throw new Error('Event not found');
  }

  return response.json();
}

export async function fetchRegistrationForm(eventId: string) {
  const response = await fetch(`${API_URL}/api/registrations/forms/event/${eventId}`, {
    cache: 'no-store'
  });

  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    throw new Error('Failed to fetch registration form');
  }

  return response.json();
}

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

export async function createRegistration(
  data: { eventId: string; teamId?: string; answers: RegistrationAnswer[] },
  token: string
) {
  const response = await fetch(`${API_URL}/api/registrations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(data)
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Registration failed' }));
    throw new Error(error.message || 'Registration failed');
  }

  return response.json();
}

export async function cancelRegistration(registrationId: string, token: string) {
  return apiJson(`/api/registrations/${registrationId}/cancel`, token, {
    method: 'PATCH'
  });
}

export async function uploadRegistrationFile(
  registrationId: string,
  fieldId: string,
  file: File,
  token: string
) {
  const upload = await apiJson(`/api/registrations/${registrationId}/files/upload-url`, token, {
    method: 'POST',
    body: JSON.stringify({ fieldId, name: file.name, type: file.type, size: file.size })
  });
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

export async function apiJson(path: string, token: string, options: RequestInit = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Request failed' }));
    throw new Error(
      Array.isArray(error.message) ? error.message.join(', ') : error.message || 'Request failed'
    );
  }
  return response.json();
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
    if ((error as Error).message.includes('not found'))
      return apiJson('/api/registrations/forms', token, {
        method: 'POST',
        body: JSON.stringify({ eventId, ...form })
      });
    throw error;
  }
}

export async function fetchMyRegistrations(token: string) {
  const response = await fetch(`${API_URL}/api/registrations/my-registrations`, {
    headers: {
      Authorization: `Bearer ${token}`
    },
    cache: 'no-store'
  });

  if (!response.ok) {
    throw new Error('Failed to fetch registrations');
  }

  return response.json();
}

export async function fetchMyTeams(token: string) {
  const response = await fetch(`${API_URL}/api/teams/my-teams`, {
    headers: {
      Authorization: `Bearer ${token}`
    },
    cache: 'no-store'
  });

  if (!response.ok) {
    throw new Error('Failed to fetch teams');
  }

  return response.json();
}

export async function fetchTeamInvitations(token: string) {
  const response = await fetch(`${API_URL}/api/teams/invitations`, {
    headers: {
      Authorization: `Bearer ${token}`
    },
    cache: 'no-store'
  });

  if (!response.ok) {
    throw new Error('Failed to fetch invitations');
  }

  return response.json();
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
