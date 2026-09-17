import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as crypto from 'crypto';

const SESSION_EXPIRY_HOURS = 24;
const SESSION_REFRESH_THRESHOLD_HOURS = 2;

export interface Session {
  userId: string;
  expiresAt: Date;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Generate a secure session token
   */
  private generateToken(): string {
    return crypto.randomBytes(32).toString('base64url');
  }

  /**
   * Create a new session for a user
   */
  async createSession(userId: string, supabaseAccessToken: string): Promise<string> {
    const token = this.generateToken();
    const expiresAt = new Date(Date.now() + SESSION_EXPIRY_HOURS * 60 * 60 * 1000);

    await this.prisma.$executeRaw`
      INSERT INTO sessions (id, user_id, token, supabase_access_token, expires_at, created_at, updated_at)
      VALUES (
        gen_random_uuid(),
        ${userId},
        ${token},
        ${supabaseAccessToken || ''},
        ${expiresAt},
        NOW(),
        NOW()
      )
    `;

    this.logger.log(`Session created for user ${userId}`);
    return token;
  }

  /**
   * Validate a session token and return session info
   */
  async validate(token: string): Promise<Session | null> {
    const sessions = await this.prisma.$queryRaw<
      Array<{
        user_id: string;
        expires_at: Date;
      }>
    >`
      SELECT user_id, expires_at
      FROM sessions
      WHERE token = ${token}
        AND expires_at > NOW()
      LIMIT 1
    `;

    if (sessions.length === 0) {
      return null;
    }

    const session = sessions[0];

    // Update last accessed time
    await this.prisma.$executeRaw`
      UPDATE sessions
      SET updated_at = NOW()
      WHERE token = ${token}
    `;

    return {
      userId: session.user_id,
      expiresAt: session.expires_at
    };
  }

  /**
   * Invalidate a session (logout)
   */
  async invalidate(token: string): Promise<void> {
    await this.prisma.$executeRaw`
      DELETE FROM sessions
      WHERE token = ${token}
    `;

    this.logger.log(`Session invalidated`);
  }

  /**
   * Refresh session if near expiry
   */
  async refresh(token: string): Promise<string | null> {
    const session = await this.validate(token);

    if (!session) {
      return null;
    }

    const now = Date.now();
    const expiresAt = new Date(session.expiresAt).getTime();
    const timeUntilExpiry = expiresAt - now;
    const refreshThreshold = SESSION_REFRESH_THRESHOLD_HOURS * 60 * 60 * 1000;

    // Only refresh if within threshold
    if (timeUntilExpiry > refreshThreshold) {
      return token;
    }

    // Create new session
    const newExpiresAt = new Date(now + SESSION_EXPIRY_HOURS * 60 * 60 * 1000);

    await this.prisma.$executeRaw`
      UPDATE sessions
      SET expires_at = ${newExpiresAt}, updated_at = NOW()
      WHERE token = ${token}
    `;

    this.logger.log(`Session refreshed for user ${session.userId}`);
    return token;
  }

  /**
   * Cleanup expired sessions (should be called periodically)
   */
  async cleanupExpired(): Promise<void> {
    const result = await this.prisma.$executeRaw`
      DELETE FROM sessions
      WHERE expires_at < NOW()
    `;

    this.logger.log(`Cleaned up ${result} expired sessions`);
  }

  /**
   * Invalidate all sessions for a user
   */
  async invalidateAllForUser(userId: string): Promise<void> {
    await this.prisma.$executeRaw`
      DELETE FROM sessions
      WHERE user_id = ${userId}
    `;

    this.logger.log(`All sessions invalidated for user ${userId}`);
  }
}
