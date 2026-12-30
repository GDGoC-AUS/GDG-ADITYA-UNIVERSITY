const LOCAL_API_URL = 'http://localhost:3001';

export function resolveInternalApiUrl(
  configuredUrl = process.env.API_URL,
  nodeEnv = process.env.NODE_ENV
): string {
  const apiUrl = configuredUrl?.trim();
  if (!apiUrl) {
    if (nodeEnv === 'production') {
      throw new Error('API_URL must be configured for production server-side API requests.');
    }
    return LOCAL_API_URL;
  }

  if (nodeEnv === 'production') {
    let parsed: URL;
    try {
      parsed = new URL(apiUrl);
    } catch {
      throw new Error('API_URL must be an absolute backend origin in production.');
    }

    const hostname = parsed.hostname.toLowerCase();
    if (
      parsed.origin !== apiUrl ||
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '[::1]'
    ) {
      throw new Error('API_URL must be a non-local absolute backend origin in production.');
    }
  }

  return apiUrl.replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  return typeof window === 'undefined' ? resolveInternalApiUrl() : '';
}
