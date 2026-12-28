/**
 * Shared origin normalization and validation utilities used by Express CORS and
 * AuthGuard same-origin CSRF enforcement.
 */

export function normalizeOrigin(raw: string | undefined | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed === '*') return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    return parsed.origin;
  } catch {
    return undefined;
  }
}

export function buildAllowedOriginSet(origins: string[], siteUrl?: string): Set<string> {
  const set = new Set<string>();
  for (const origin of origins) {
    const normalized = normalizeOrigin(origin);
    if (normalized) set.add(normalized);
  }
  const normalizedSiteUrl = normalizeOrigin(siteUrl);
  if (normalizedSiteUrl && normalizedSiteUrl.startsWith('https://')) {
    set.add(normalizedSiteUrl);
  }
  return set;
}

export interface CsrfCheckResult {
  allowed: boolean;
  reason?: string;
  resolvedOrigin?: string;
}

export function evaluateSameOriginCsrf(
  headers: {
    origin?: string;
    referer?: string;
    host?: string;
    'x-forwarded-proto'?: string;
    'sec-fetch-site'?: string;
  },
  allowedOrigins: Set<string>,
  requestProtocol?: string
): CsrfCheckResult {
  const rawOrigin = headers.origin;

  // Explicit `Origin: null` (sandboxed iframe / opaque origin) must never pass CSRF
  if (typeof rawOrigin === 'string' && rawOrigin.trim().toLowerCase() === 'null') {
    return { allowed: false, reason: 'opaque_null_origin', resolvedOrigin: 'null' };
  }

  let resolvedOrigin = normalizeOrigin(rawOrigin);
  if (typeof rawOrigin === 'string' && rawOrigin.trim().length > 0 && !resolvedOrigin) {
    return { allowed: false, reason: 'malformed_origin_header', resolvedOrigin: rawOrigin.trim() };
  }

  if (!resolvedOrigin && headers.referer) {
    resolvedOrigin = normalizeOrigin(headers.referer);
    if (!resolvedOrigin) {
      return { allowed: false, reason: 'malformed_referer_header' };
    }
  }

  const secFetchSite =
    typeof headers['sec-fetch-site'] === 'string'
      ? headers['sec-fetch-site'].trim().toLowerCase()
      : undefined;

  if (!resolvedOrigin) {
    if (secFetchSite === 'cross-site') {
      return { allowed: false, reason: 'cross_site_sec_fetch_without_origin' };
    }
    return { allowed: true };
  }

  if (allowedOrigins.has(resolvedOrigin)) {
    return { allowed: true, resolvedOrigin };
  }

  // Exact same-origin host match (e.g., direct API requests where Host matches Origin host)
  const hostHeader = typeof headers.host === 'string' ? headers.host.trim().toLowerCase() : '';
  if (hostHeader) {
    try {
      const parsed = new URL(resolvedOrigin);
      const proto =
        typeof headers['x-forwarded-proto'] === 'string'
          ? headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
          : requestProtocol?.toLowerCase();
      const expectedScheme = proto ? `${proto}:` : parsed.protocol;
      if (parsed.host.toLowerCase() === hostHeader && parsed.protocol === expectedScheme) {
        return { allowed: true, resolvedOrigin };
      }
    } catch {
      return { allowed: false, reason: 'unparseable_origin', resolvedOrigin };
    }
  }

  return { allowed: false, reason: 'origin_not_allowlisted', resolvedOrigin };
}
