import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PostgresService } from '../database/postgres.service';
import { generateOpaqueToken, hashOpaqueToken } from './password.util';

const REFRESH_THRESHOLD_HOURS = 2;

export interface SessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private readonly ttlHours: number;

  constructor(
    private readonly db: PostgresService,
    private readonly configService: ConfigService
  ) {
    this.ttlHours = this.configService.get<number>('auth.sessionTtlHours', 24);
  }

  /**
   * Create a new session and persist only the SHA-256 hash of the raw token.
   */
  async createSession(
    userId: string,
    meta?: { ipAddress?: string; userAgent?: string }
  ): Promise<{ rawToken: string; expiresAt: Date }> {
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + this.ttlHours * 60 * 60 * 1000);

    await this.db.sql`
      INSERT INTO sessions (id, user_id, token_hash, ip_address, user_agent, expires_at, created_at, updated_at)
      VALUES (
        gen_random_uuid(),
        ${userId},
        ${tokenHash},
        ${meta?.ipAddress ?? null},
        ${meta?.userAgent?.slice(0, 255) ?? null},
        ${expiresAt},
        NOW(),
        NOW()
      )
    `;

    this.logger.log(`Session created for user ${userId}`);
    return { rawToken, expiresAt };
  }

  /**
   * Validate a raw session token by looking up its SHA-256 hash.
   */
  async validate(rawToken: string): Promise<SessionRecord | null> {
    if (!rawToken || rawToken.length < 16) return null;
    const tokenHash = hashOpaqueToken(rawToken);

    const rows = await this.db.sql<SessionRecord[]>`
      SELECT id, user_id AS "userId", expires_at AS "expiresAt"
      FROM sessions
      WHERE token_hash = ${tokenHash}
      LIMIT 1
    `;
    const session = rows[0];

    if (!session || new Date(session.expiresAt) <= new Date()) {
      return null;
    }

    const expiresAt = new Date(session.expiresAt);
    const timeUntilExpiry = expiresAt.getTime() - Date.now();
    const thresholdMs = REFRESH_THRESHOLD_HOURS * 60 * 60 * 1000;
    if (timeUntilExpiry <= thresholdMs) {
      const nextExpiry = new Date(Date.now() + this.ttlHours * 60 * 60 * 1000);
      await this.db.sql`
        UPDATE sessions
        SET expires_at = ${nextExpiry}, updated_at = NOW()
        WHERE id = ${session.id}
      `;
      return { id: session.id, userId: session.userId, expiresAt: nextExpiry };
    }

    return { id: session.id, userId: session.userId, expiresAt };
  }

  async invalidate(rawToken: string): Promise<void> {
    if (!rawToken) return;
    const tokenHash = hashOpaqueToken(rawToken);
    await this.db.sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`;
  }

  async refresh(rawToken: string): Promise<{ rawToken: string; expiresAt: Date } | null> {
    const valid = await this.validate(rawToken);
    if (!valid) return null;
    const nextExpiry = new Date(Date.now() + this.ttlHours * 60 * 60 * 1000);
    await this.db.sql`
      UPDATE sessions
      SET expires_at = ${nextExpiry}, updated_at = NOW()
      WHERE id = ${valid.id}
    `;
    return { rawToken, expiresAt: nextExpiry };
  }

  async invalidateAllForUser(userId: string): Promise<void> {
    await this.db.sql`DELETE FROM sessions WHERE user_id = ${userId}`;
  }

  async cleanupExpired(): Promise<number> {
    const result = await this.db.sql`DELETE FROM sessions WHERE expires_at < NOW()`;
    return result.count;
  }
}
