import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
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
    private readonly prisma: PrismaService,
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

    await this.prisma.session.create({
      data: {
        userId,
        tokenHash,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent?.slice(0, 255),
        expiresAt
      }
    });

    this.logger.log(`Session created for user ${userId}`);
    return { rawToken, expiresAt };
  }

  /**
   * Validate a raw session token by looking up its SHA-256 hash.
   */
  async validate(rawToken: string): Promise<SessionRecord | null> {
    if (!rawToken || rawToken.length < 16) return null;
    const tokenHash = hashOpaqueToken(rawToken);

    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true }
    });

    if (!session || session.expiresAt <= new Date()) {
      return null;
    }

    // Slide expiry forward if within threshold
    const timeUntilExpiry = session.expiresAt.getTime() - Date.now();
    const thresholdMs = REFRESH_THRESHOLD_HOURS * 60 * 60 * 1000;
    if (timeUntilExpiry <= thresholdMs) {
      const nextExpiry = new Date(Date.now() + this.ttlHours * 60 * 60 * 1000);
      await this.prisma.session.update({
        where: { id: session.id },
        data: { expiresAt: nextExpiry }
      });
      return { ...session, expiresAt: nextExpiry };
    }

    return session;
  }

  async invalidate(rawToken: string): Promise<void> {
    if (!rawToken) return;
    const tokenHash = hashOpaqueToken(rawToken);
    await this.prisma.session.deleteMany({ where: { tokenHash } });
  }

  async refresh(rawToken: string): Promise<{ rawToken: string; expiresAt: Date } | null> {
    const valid = await this.validate(rawToken);
    if (!valid) return null;
    const nextExpiry = new Date(Date.now() + this.ttlHours * 60 * 60 * 1000);
    await this.prisma.session.update({
      where: { id: valid.id },
      data: { expiresAt: nextExpiry }
    });
    return { rawToken, expiresAt: nextExpiry };
  }

  async invalidateAllForUser(userId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  async cleanupExpired(): Promise<number> {
    const result = await this.prisma.session.deleteMany({
      where: { expiresAt: { lt: new Date() } }
    });
    return result.count;
  }
}
