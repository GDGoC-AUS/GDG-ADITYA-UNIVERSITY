/**
 * Same-origin API client for authenticated Admin Dashboard requests.
 * Authentication relies exclusively on the HttpOnly `gdg_session` cookie.
 * NO reusable authentication tokens are ever stored in localStorage.
 */

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    cache: 'no-store',
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const rawMsg = payload.message;
    const message = Array.isArray(rawMsg)
      ? rawMsg.join(', ')
      : typeof rawMsg === 'string'
        ? rawMsg
        : `Request failed (${response.status})`;
    const err = new Error(message) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'ORGANIZER' | 'EDITOR' | 'PARTICIPANT';
  emailVerified: boolean;
  profilePhoto?: string | null;
}

let inFlightMeRequest: Promise<SessionUser | null> | null = null;

/**
 * Coalesces simultaneous /auth/me calls within the same render tick without
 * caching sensitive authentication responses across time.
 */
export async function fetchCurrentAdmin(): Promise<SessionUser | null> {
  if (inFlightMeRequest) return inFlightMeRequest;
  inFlightMeRequest = apiRequest<SessionUser>('/auth/me')
    .catch(() => null)
    .finally(() => {
      inFlightMeRequest = null;
    });
  return inFlightMeRequest;
}

export async function adminLogout(): Promise<void> {
  await fetch('/api/v1/auth/logout', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store'
  }).catch(() => {});
}
