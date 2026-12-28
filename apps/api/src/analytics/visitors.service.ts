import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { PostgresService } from '../database/postgres.service';
import { formatSafeDatabaseError } from '../database/postgres.errors';

export const VISITOR_COOKIE_NAME = 'gdg_vid';
export const VISITOR_COOKIE_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000; // 180 days

const VALID_VISITOR_TOKEN_RE = /^[A-Za-z0-9_-]{20,128}$/;

const BOT_USER_AGENT_RE =
  /bot|crawl|spider|slurp|bingpreview|mediapartners|adsbot|headless|phantom|selenium|playwright|puppeteer|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|datadog|newrelic|site24x7|render|vercel|curl|wget|python|httpclient|node-fetch|undici|axios|got\/|httpie|postman|insomnia|ahrefs|semrush|mj12bot|dotbot|bytespider|gptbot|claudebot|anthropic-ai|ccbot|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot|slackbot|discordbot|applebot|yandex/i;

export interface VisitorTrackResult {
  totalVisitors: number;
  counted: boolean;
  ignored?: boolean;
  /** Newly generated opaque token to set as an HttpOnly cookie (never persisted raw). */
  newCookieToken?: string;
}

export function isAutomatedTraffic(headers: {
  'user-agent'?: string;
  purpose?: string;
  'sec-purpose'?: string;
  'x-moz'?: string;
}): boolean {
  const purpose = (
    headers['sec-purpose'] ||
    headers.purpose ||
    headers['x-moz'] ||
    ''
  ).toLowerCase();
  if (purpose.includes('prefetch') || purpose.includes('preview')) {
    return true;
  }

  const ua = (headers['user-agent'] || '').trim();
  if (ua.length < 8) {
    return true;
  }

  return BOT_USER_AGENT_RE.test(ua);
}

export function hashVisitorToken(rawToken: string): string {
  return crypto.createHash('sha256').update(`gdg_vid:${rawToken}`).digest('hex');
}

export function parseValidVisitorToken(rawToken: unknown): string | undefined {
  if (typeof rawToken !== 'string') return undefined;
  const trimmed = rawToken.trim();
  return VALID_VISITOR_TOKEN_RE.test(trimmed) ? trimmed : undefined;
}

@Injectable()
export class VisitorsService {
  private readonly logger = new Logger(VisitorsService.name);

  constructor(private readonly db: PostgresService) {}

  async getTotalVisitors(): Promise<number> {
    if (!this.db.isConfigured) {
      return 0;
    }

    try {
      const rows = await this.db.sql<Array<{ count: number }>>`
        SELECT COUNT(*)::int AS count FROM site_visitors
      `;
      return Math.max(0, Number(rows[0]?.count ?? 0));
    } catch (error) {
      this.logger.warn(`Failed to query site_visitors count: ${formatSafeDatabaseError(error)}`);
      return 0;
    }
  }

  async trackVisit(params: {
    rawCookieToken?: unknown;
    headers: {
      'user-agent'?: string;
      purpose?: string;
      'sec-purpose'?: string;
      'x-moz'?: string;
    };
  }): Promise<VisitorTrackResult> {
    if (isAutomatedTraffic(params.headers)) {
      const totalVisitors = await this.getTotalVisitors();
      return { totalVisitors, counted: false, ignored: true };
    }

    const existingToken = parseValidVisitorToken(params.rawCookieToken);
    const activeToken = existingToken || crypto.randomBytes(24).toString('base64url');
    const newCookieToken = existingToken ? undefined : activeToken;
    const visitorHash = hashVisitorToken(activeToken);

    if (!this.db.isConfigured) {
      return { totalVisitors: 0, counted: false };
    }

    try {
      const inserted = await this.db.sql<Array<{ id: string }>>`
        INSERT INTO site_visitors (id, visitor_hash, first_seen_at, last_seen_at, visit_count)
        VALUES (gen_random_uuid()::text, ${visitorHash}, NOW(), NOW(), 1)
        ON CONFLICT (visitor_hash) DO NOTHING
        RETURNING id
      `;

      const counted = inserted.length > 0;

      if (!counted) {
        // Throttled touch (at most once per hour per visitor) avoids write amplification on page refreshes
        await this.db.sql`
          UPDATE site_visitors
          SET last_seen_at = NOW(), visit_count = visit_count + 1
          WHERE visitor_hash = ${visitorHash}
            AND last_seen_at < NOW() - INTERVAL '1 hour'
        `;
      }

      const totalVisitors = await this.getTotalVisitors();
      return {
        totalVisitors,
        counted,
        ...(newCookieToken ? { newCookieToken } : {})
      };
    } catch (error) {
      this.logger.warn(`Failed to record visitor: ${formatSafeDatabaseError(error)}`);
      const totalVisitors = await this.getTotalVisitors();
      return { totalVisitors, counted: false };
    }
  }
}
