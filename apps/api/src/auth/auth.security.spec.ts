import { Test } from '@nestjs/testing';
import * as crypto from 'crypto';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import { SessionService } from './session.service';
import { AuditService } from '../audit/audit.service';

describe('authentication security', () => {
  it('does not allow OTP verification for participants or archived users', async () => {
    const otpService = { verify: jest.fn() };
    const prisma = {
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ id: 'participant-1', role: 'PARTICIPANT', archivedAt: null })
          .mockResolvedValueOnce({ id: 'admin-1', role: 'SUPER_ADMIN', archivedAt: new Date() })
      }
    };
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(false) } },
        { provide: PrismaService, useValue: prisma },
        { provide: OtpService, useValue: otpService },
        { provide: SessionService, useValue: {} },
        { provide: AuditService, useValue: { log: jest.fn() } }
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
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([
        {
          id: 'otp-1',
          code: crypto.createHash('sha256').update(code).digest('hex'),
          attempts: 0
        }
      ]),
      $executeRaw: jest.fn().mockResolvedValue(1)
    };
    const prisma = {
      $transaction: jest
        .fn()
        .mockImplementation(async (callback: (client: unknown) => unknown) => callback(tx))
    };
    const module = await Test.createTestingModule({
      providers: [
        OtpService,
        { provide: PrismaService, useValue: prisma },
        { provide: EmailService, useValue: {} }
      ]
    }).compile();
    const service = module.get(OtpService);

    await expect(service.verify('admin-1', code)).resolves.toBe(true);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.$executeRaw).toHaveBeenCalledTimes(2);
  });

  it('cleans up expired OTP records correctly', async () => {
    const prisma = {
      $executeRaw: jest.fn().mockResolvedValue(5)
    };
    const module = await Test.createTestingModule({
      providers: [
        OtpService,
        { provide: PrismaService, useValue: prisma },
        { provide: EmailService, useValue: {} }
      ]
    }).compile();
    const service = module.get(OtpService);

    await service.cleanupExpired();
    expect(prisma.$executeRaw).toHaveBeenCalled();
  });

  it('cleans up expired sessions correctly via Prisma deleteMany', async () => {
    const prisma = {
      session: {
        deleteMany: jest.fn().mockResolvedValue({ count: 3 })
      }
    };
    const module = await Test.createTestingModule({
      providers: [
        SessionService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(24) } }
      ]
    }).compile();
    const service = module.get(SessionService);

    await expect(service.cleanupExpired()).resolves.toBe(3);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lt: expect.any(Date) } }
    });
  });

  it('stores only SHA-256 hashed session tokens in the database', async () => {
    const prisma = {
      session: {
        create: jest.fn().mockResolvedValue({ id: 'sess-1' })
      }
    };
    const module = await Test.createTestingModule({
      providers: [
        SessionService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(24) } }
      ]
    }).compile();
    const service = module.get(SessionService);

    const { rawToken } = await service.createSession('user-1', { ipAddress: '127.0.0.1' });
    const createCall = prisma.session.create.mock.calls[0][0];
    expect(createCall.data.tokenHash).not.toBe(rawToken);
    expect(createCall.data.tokenHash).toBe(
      crypto.createHash('sha256').update(rawToken).digest('hex')
    );
  });
});
