import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@gdg/types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OtpService } from './otp.service';
import { SessionService } from './session.service';
import { verifyPassword } from './password.util';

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

const ADMIN_ROLES = new Set<string>([UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.EDITOR]);

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly requireAdminOtp: boolean;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly otpService: OtpService,
    private readonly sessionService: SessionService,
    private readonly auditService: AuditService
  ) {
    this.requireAdminOtp = this.configService.get<boolean>('auth.requireAdminOtp', false);
  }

  /**
   * Unified PostgreSQL-backed authentication.
   * Uses scrypt password verification + SHA-256 hashed DB sessions in HttpOnly cookies.
   */
  async login(
    email: string,
    password: string,
    meta?: { ipAddress?: string; userAgent?: string }
  ): Promise<LoginResult> {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail }
    });

    if (!user || user.archivedAt || !verifyPassword(password, user.passwordHash)) {
      this.logger.warn(`Failed login attempt for ${normalizedEmail}`);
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
      throw new UnauthorizedException('Invalid email or password');
    }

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
      return {
        requiresOtp: true,
        user: authUser
      };
    }

    const { rawToken, expiresAt } = await this.sessionService.createSession(user.id, meta);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() }
    });

    await this.auditService.log({
      userId: user.id,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'User',
      entityId: user.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent
    });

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
    const user = await this.prisma.user.findUnique({
      where: { id: userId }
    });

    if (!user || user.archivedAt || !ADMIN_ROLES.has(user.role)) {
      throw new UnauthorizedException('Invalid OTP verification request');
    }

    const valid = await this.otpService.verify(userId, code);
    if (!valid) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    const { rawToken, expiresAt } = await this.sessionService.createSession(userId, meta);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() }
    });

    await this.auditService.log({
      userId: user.id,
      action: 'AUTH_OTP_VERIFIED',
      entityType: 'User',
      entityId: user.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent
    });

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
    const session = await this.sessionService.validate(rawToken);
    if (!session) return null;

    const user = await this.prisma.user.findUnique({
      where: { id: session.userId }
    });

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
