import { HealthResponse, VersionResponse } from '@gdg/types';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== 'undefined' ? 'http://localhost:3001' : 'http://localhost:3001');

export async function fetchHealth(): Promise<{
  data: HealthResponse | null;
  error: string | null;
  latencyMs: number;
}> {
  const startTime = Date.now();
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/health`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/json'
      }
    });

    const latencyMs = Date.now() - startTime;

    if (!res.ok) {
      return {
        data: null,
        error: `API responded with status: ${res.status} ${res.statusText}`,
        latencyMs
      };
    }

    const data: HealthResponse = await res.json();
    return { data, error: null, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - startTime;
    return {
      data: null,
      error: (err as Error).message || 'Failed to connect to backend API',
      latencyMs
    };
  }
}

export async function fetchVersion(): Promise<{
  data: VersionResponse | null;
  error: string | null;
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/version`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/json'
      }
    });

    if (!res.ok) {
      return { data: null, error: `Status: ${res.status}` };
    }

    const data: VersionResponse = await res.json();
    return { data, error: null };
  } catch (err) {
    return { data: null, error: (err as Error).message };
  }
}

export { API_BASE_URL };
