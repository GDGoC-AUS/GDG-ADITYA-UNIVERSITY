import { Test } from '@nestjs/testing';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@gdg/types';
import * as crypto from 'crypto';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { PostgresService } from '../database/postgres.service';
import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import { SessionService } from './session.service';
import { AuditService } from '../audit/audit.service';
import { RolesGuard } from './roles.guard';
import { hashPassword } from './password.util';

describe('authentication security', () => {
  it('does not allow OTP verification for participants or archived users', async () => {
    const otpService = { verify: jest.fn() };
    const sql = jest
      .fn()
      .mockResolvedValueOnce([{ id: 'participant-1', role: 'PARTICIPANT', archivedAt: null }])
      .mockResolvedValueOnce([{ id: 'admin-1', role: 'SUPER_ADMIN', archivedAt: new Date() }]);

    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(false) } },
        { provide: PostgresService, useValue: { sql } },
        { provide: OtpService, useValue: otpService },
        { provide: SessionService, useValue: {} },
        { provide: AuditService, useValue: { log: jest.fn() } },
        {
          provide: EmailService,
          useValue: { sendSecurityNotification: jest.fn().mockResolvedValue(undefined) }
        }
      ]
    }).compile();
    const service = module.get(AuthService);

    await expect(service.verifyOtp('participant-1', '123456')).rejects.toThrow(
      'Invalid OTP verification request'
    );
    await expect(service.verifyOtp('admin-1', '123456')).rejects.toThrow(
      'Invalid OTP verification request'
    );
    expect(otpService.verify).not.toHaveBeenCalled();
  });

  it('verifies the hashed OTP inside a transaction', async () => {
    const code = '123456';
    const tx = jest
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'otp-1',
          code: crypto.createHash('sha256').update(code).digest('hex'),
          attempts: 0
        }
      ])
      .mockResolvedValueOnce([]) // attempts + 1
      .mockResolvedValueOnce([]); // used = true
    const db = {
      withTransaction: jest
        .fn()
        .mockImplementation(async (callback: (client: unknown) => unknown) => callback(tx))
    };
    const module = await Test.createTestingModule({
      providers: [
        OtpService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: {} }
      ]
    }).compile();
    const service = module.get(OtpService);

    await expect(service.verify('admin-1', code)).resolves.toBe(true);
    expect(db.withTransaction).toHaveBeenCalled();
    expect(tx).toHaveBeenCalledTimes(3);
  });

  it('cleans up expired OTP records correctly', async () => {
    const sql = jest.fn().mockResolvedValue(Object.assign([], { count: 5 }));
    const module = await Test.createTestingModule({
      providers: [
        OtpService,
        { provide: PostgresService, useValue: { sql } },
        { provide: EmailService, useValue: {} }
      ]
    }).compile();
    const service = module.get(OtpService);

    await service.cleanupExpired();
    expect(sql).toHaveBeenCalledTimes(1);
  });

  it('cleans up expired sessions correctly via SQL DELETE', async () => {
    const sql = jest.fn().mockResolvedValue(Object.assign([], { count: 3 }));
    const module = await Test.createTestingModule({
      providers: [
        SessionService,
        { provide: PostgresService, useValue: { sql } },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(24) } }
      ]
    }).compile();
    const service = module.get(SessionService);

    await expect(service.cleanupExpired()).resolves.toBe(3);
    expect(sql).toHaveBeenCalledTimes(1);
  });

  it('stores only SHA-256 hashed session tokens in the database', async () => {
    const sql = jest.fn().mockResolvedValue([]);
    const module = await Test.createTestingModule({
      providers: [
        SessionService,
        { provide: PostgresService, useValue: { sql } },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(24) } }
      ]
    }).compile();
    const service = module.get(SessionService);

    const { rawToken } = await service.createSession('user-1', { ipAddress: '127.0.0.1' });
    const expectedHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const values = sql.mock.calls[0].slice(1);
    expect(values).not.toContain(rawToken);
    expect(values).toContain(expectedHash);
  });

  it('rejects null password_hash, wrong password, and unknown email, and succeeds with scrypt hash', async () => {
    const validHash = hashPassword('StrongPass!2026');
    const sql = jest
      .fn()
      // 1. User with NULL password_hash
      .mockResolvedValueOnce([
        {
          id: 'u-null',
          email: 'admin.gdg@adityauniversity.in',
          name: 'Admin',
          role: 'ADMIN',
          passwordHash: null,
          emailVerified: true,
          profilePhoto: null,
          archivedAt: null
        }
      ])
      // 2. User with valid password_hash (wrong password attempt)
      .mockResolvedValueOnce([
        {
          id: 'u-super',
          email: 'super@adityauniversity.in',
          name: 'Super Admin',
          role: UserRole.SUPER_ADMIN,
          passwordHash: validHash,
          emailVerified: true,
          profilePhoto: null,
          archivedAt: null
        }
      ])
      // 3. Nonexistent email
      .mockResolvedValueOnce([])
      // 4. Valid login (mixed case email)
      .mockResolvedValueOnce([
        {
          id: 'u-super',
          email: 'super@adityauniversity.in',
          name: 'Super Admin',
          role: UserRole.SUPER_ADMIN,
          passwordHash: validHash,
          emailVerified: true,
          profilePhoto: null,
          archivedAt: null
        }
      ])
      // 5. last_login_at update
      .mockResolvedValueOnce([]);

    const sessionService = {
      createSession: jest.fn().mockResolvedValue({
        rawToken: 'raw-session-token-1234567890',
        expiresAt: new Date(Date.now() + 3600_000)
      }),
      validate: jest.fn(),
      invalidate: jest.fn().mockResolvedValue(undefined)
    };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };

    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(false) } },
        { provide: PostgresService, useValue: { sql } },
        { provide: OtpService, useValue: { generateAndSend: jest.fn(), verify: jest.fn() } },
        { provide: SessionService, useValue: sessionService },
        { provide: AuditService, useValue: auditService },
        {
          provide: EmailService,
          useValue: { sendSecurityNotification: jest.fn().mockResolvedValue(undefined) }
        }
      ]
    }).compile();

    const authService = module.get(AuthService);

    await expect(
      authService.login('admin.gdg@adityauniversity.in', 'Anything!123')
    ).rejects.toThrow(UnauthorizedException);
    await expect(authService.login('super@adityauniversity.in', 'WrongPass!123')).rejects.toThrow(
      UnauthorizedException
    );
    await expect(
      authService.login('missing@adityauniversity.in', 'StrongPass!2026')
    ).rejects.toThrow(UnauthorizedException);

    const loginRes = await authService.login('  SUPER@adityauniversity.in ', 'StrongPass!2026');
    expect(loginRes.requiresOtp).toBe(false);
    expect(loginRes.rawToken).toBe('raw-session-token-1234567890');
    expect(loginRes.user.role).toBe(UserRole.SUPER_ADMIN);
    expect(sql.mock.calls[3][0].join(' ')).toContain('LOWER(email)');

    await authService.logout('raw-session-token-1234567890', 'u-super');
    expect(sessionService.invalidate).toHaveBeenCalledWith('raw-session-token-1234567890');
  });

  it('enforces SUPER_ADMIN vs PARTICIPANT access in RolesGuard', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([UserRole.ORGANIZER])
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    const makeCtx = (role: UserRole) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'u1', role } })
        })
      }) as never;

    expect(guard.canActivate(makeCtx(UserRole.SUPER_ADMIN))).toBe(true);
    expect(() => guard.canActivate(makeCtx(UserRole.PARTICIPANT))).toThrow(ForbiddenException);
  });
});
