import {
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
  Logger
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { AuditService } from '../audit/audit.service';
import { EmailService } from './email.service';
import { OtpService } from './otp.service';
import { SessionService } from './session.service';
import { verifyPasswordAsync } from './password.util';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  emailVerified: boolean;
  profilePhoto?: string | null;
}

export interface LoginResult {
  requiresOtp: boolean;
  rawToken?: string;
  expiresAt?: Date;
  user: AuthUser;
}

interface DbUserAuthRow {
  id: string;
  email: string;
  name: string;
  role: string;
  passwordHash: string | null;
  emailVerified: boolean;
  profilePhoto: string | null;
  archivedAt: Date | null;
}

const ADMIN_ROLES = new Set<string>([
  UserRole.SUPER_ADMIN,
  'ADMIN',
  UserRole.ORGANIZER,
  UserRole.EDITOR
]);

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly requireAdminOtp: boolean;
  private readonly failedAttempts = new Map<string, { count: number; lockedUntil: number }>();

  constructor(
    private readonly configService: ConfigService,
    private readonly db: PostgresService,
    private readonly otpService: OtpService,
    private readonly sessionService: SessionService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService
  ) {
    this.requireAdminOtp = this.configService.get<boolean>('auth.requireAdminOtp', false);
  }

  private cooldownKey(email: string, ipAddress?: string): string {
    return `${email}|${ipAddress || 'unknown'}`;
  }

  private checkLoginCooldown(key: string): void {
    const entry = this.failedAttempts.get(key);
    if (!entry) return;
    if (entry.lockedUntil > Date.now()) {
      throw new HttpException(
        'Too many failed login attempts. Please try again shortly.',
        HttpStatus.TOO_MANY_REQUESTS
      );
    }
    if (entry.lockedUntil > 0 && entry.lockedUntil <= Date.now()) {
      entry.lockedUntil = 0;
    }
  }

  private async recordFailedAttempt(
    key: string,
    email: string,
    userId?: string,
    meta?: { ipAddress?: string; userAgent?: string }
  ): Promise<void> {
    const entry = this.failedAttempts.get(key) ?? { count: 0, lockedUntil: 0 };
    entry.count += 1;

    let cooldownMs = 0;
    if (entry.count >= 15) cooldownMs = 15 * 60_000;
    else if (entry.count >= 10) cooldownMs = 5 * 60_000;
    else if (entry.count >= 5) cooldownMs = 60_000;

    if (cooldownMs > 0) {
      entry.lockedUntil = Date.now() + cooldownMs;
      if (userId) {
        await this.auditService.log({
          userId,
          action: 'AUTH_LOGIN_LOCKED',
          entityType: 'User',
          entityId: userId,
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
          metadata: { attempts: entry.count, cooldownSeconds: cooldownMs / 1000 }
        });
      }
      if (entry.count === 5 || entry.count === 10 || entry.count === 15) {
        void this.emailService
          .sendSecurityNotification(
            'Repeated failed login attempts detected',
            `Account: ${email}\nIP: ${meta?.ipAddress || 'unknown'}\nFailed attempts: ${entry.count}\nCooldown applied: ${cooldownMs / 1000}s`,
            userId
          )
          .catch(() => {});
      }
    }

    if (this.failedAttempts.size > 500) {
      const now = Date.now();
      for (const [k, v] of this.failedAttempts.entries()) {
        if (v.lockedUntil <= now && v.count < 5) this.failedAttempts.delete(k);
      }
    }
    this.failedAttempts.set(key, entry);
  }

  private async findUserByEmail(email: string): Promise<DbUserAuthRow | undefined> {
    const rows = await this.db.sql<DbUserAuthRow[]>`
      SELECT
        id,
        email,
        name,
        role,
        password_hash AS "passwordHash",
        email_verified AS "emailVerified",
        profile_photo AS "profilePhoto",
        archived_at AS "archivedAt"
      FROM users
      WHERE LOWER(email) = ${email}
      LIMIT 1
    `;
    return rows[0];
  }

  private async findUserById(id: string): Promise<DbUserAuthRow | undefined> {
    const rows = await this.db.sql<DbUserAuthRow[]>`
      SELECT
        id,
        email,
        name,
        role,
        password_hash AS "passwordHash",
        email_verified AS "emailVerified",
        profile_photo AS "profilePhoto",
        archived_at AS "archivedAt"
      FROM users
      WHERE id = ${id}
      LIMIT 1
    `;
    return rows[0];
  }

  async login(
    email: string,
    password: string,
    meta?: { ipAddress?: string; userAgent?: string }
  ): Promise<LoginResult> {
    const totalStart = Date.now();
    const normalizedEmail = email.trim().toLowerCase();
    const lockKey = this.cooldownKey(normalizedEmail, meta?.ipAddress);
    this.checkLoginCooldown(lockKey);

    const lookupStart = Date.now();
    const user = await this.findUserByEmail(normalizedEmail);
    const lookupMs = Date.now() - lookupStart;

    const kdfStart = Date.now();
    const passwordValid =
      Boolean(user) &&
      !user!.archivedAt &&
      (await verifyPasswordAsync(password, user!.passwordHash));
    const kdfMs = Date.now() - kdfStart;

    if (!user || user.archivedAt || !passwordValid) {
      this.logger.warn(
        `Failed login attempt (lookupMs=${lookupMs}, kdfMs=${kdfMs}, totalMs=${Date.now() - totalStart})`
      );
      if (user) {
        await this.auditService.log({
          userId: user.id,
          action: 'AUTH_LOGIN_FAILED',
          entityType: 'User',
          entityId: user.id,
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent
        });
      }
      await this.recordFailedAttempt(lockKey, normalizedEmail, user?.id, meta);
      throw new UnauthorizedException('Invalid email or password');
    }

    this.failedAttempts.delete(lockKey);

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      emailVerified: user.emailVerified,
      profilePhoto: user.profilePhoto
    };

    if (this.requireAdminOtp && ADMIN_ROLES.has(user.role)) {
      await this.otpService.generateAndSend(user.id, user.email, user.name);
      this.logger.log(
        `Login OTP issued (lookupMs=${lookupMs}, kdfMs=${kdfMs}, totalMs=${Date.now() - totalStart})`
      );
      return { requiresOtp: true, user: authUser };
    }

    // Parallelize independent DB writes so remote Supabase round-trips overlap (~3x -> ~1x RTT)
    const persistStart = Date.now();
    const [{ rawToken, expiresAt }] = await Promise.all([
      this.sessionService.createSession(user.id, meta),
      this.db.sql`
        UPDATE users
        SET last_login_at = NOW(), updated_at = NOW()
        WHERE id = ${user.id}
      `,
      this.auditService.log({
        userId: user.id,
        action: 'AUTH_LOGIN_SUCCESS',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent
      })
    ]);
    const persistMs = Date.now() - persistStart;

    this.logger.log(
      `Login completed (lookupMs=${lookupMs}, kdfMs=${kdfMs}, persistMs=${persistMs}, totalMs=${Date.now() - totalStart})`
    );

    return {
      requiresOtp: false,
      rawToken,
      expiresAt,
      user: authUser
    };
  }

  async verifyOtp(
    userId: string,
    code: string,
    meta?: { ipAddress?: string; userAgent?: string }
  ): Promise<{ rawToken: string; expiresAt: Date; user: AuthUser }> {
    const user = await this.findUserById(userId);

    if (!user || user.archivedAt || !ADMIN_ROLES.has(user.role)) {
      throw new UnauthorizedException('Invalid OTP verification request');
    }

    const valid = await this.otpService.verify(userId, code);
    if (!valid) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    const [{ rawToken, expiresAt }] = await Promise.all([
      this.sessionService.createSession(userId, meta),
      this.db.sql`
        UPDATE users
        SET last_login_at = NOW(), updated_at = NOW()
        WHERE id = ${user.id}
      `,
      this.auditService.log({
        userId: user.id,
        action: 'AUTH_OTP_VERIFIED',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent
      })
    ]);

    return {
      rawToken,
      expiresAt,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role as UserRole,
        emailVerified: user.emailVerified,
        profilePhoto: user.profilePhoto
      }
    };
  }

  async validateSession(rawToken: string): Promise<AuthUser | null> {
    if (typeof this.sessionService.validateWithUser === 'function') {
      const joined = await this.sessionService.validateWithUser(rawToken);
      if (!joined) return null;
      return {
        id: joined.id,
        email: joined.email,
        name: joined.name,
        role: joined.role as UserRole,
        emailVerified: joined.emailVerified,
        profilePhoto: joined.profilePhoto
      };
    }

    const session = await this.sessionService.validate(rawToken);
    if (!session) return null;

    const user = await this.findUserById(session.userId);
    if (!user || user.archivedAt) return null;

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      emailVerified: user.emailVerified,
      profilePhoto: user.profilePhoto
    };
  }

  async logout(rawToken: string, userId?: string): Promise<void> {
    await this.sessionService.invalidate(rawToken);
    if (userId) {
      await this.auditService.log({
        userId,
        action: 'AUTH_LOGOUT',
        entityType: 'User',
        entityId: userId
      });
    }
  }

  async refreshSession(rawToken: string): Promise<{ rawToken: string; expiresAt: Date } | null> {
    return this.sessionService.refresh(rawToken);
  }
}
