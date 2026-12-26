import { ConfigService } from '@nestjs/config';
import { EmailStatus } from '@prisma/client';
import { EmailService } from './email.service';

describe('EmailService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function makeConfig(overrides: Record<string, string | undefined> = {}) {
    const map: Record<string, string | undefined> = {
      nodeEnv: 'production',
      resendApiKey: 're_test_key',
      emailFrom: 'GDG Aditya University <onboarding@resend.dev>',
      adminContactEmail: 'owner@example.com',
      ...overrides
    };
    return {
      get: jest.fn((key: string) => map[key])
    } as unknown as ConfigService;
  }

  function makePrisma() {
    return {
      emailDeliveryLog: {
        create: jest.fn().mockResolvedValue({ id: 'log-1' }),
        update: jest.fn().mockResolvedValue({ id: 'log-1' }),
        findMany: jest.fn().mockResolvedValue([])
      }
    };
  }

  it('persists PENDING log and marks SENT when Resend accepts email', async () => {
    const prisma = makePrisma();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 're_msg_123' })
    }) as unknown as typeof fetch;

    const service = new EmailService(makeConfig(), prisma as never);
    const result = await service.deliver({
      to: 'student@adityauniversity.in',
      subject: 'Registration Confirmed',
      text: 'Hello student',
      template: 'registration_confirmation'
    });

    expect(result).toEqual({
      status: EmailStatus.SENT,
      logId: 'log-1',
      providerMessageId: 're_msg_123'
    });
    expect(prisma.emailDeliveryLog.create).toHaveBeenCalledTimes(1);
    expect(prisma.emailDeliveryLog.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'log-1' },
        data: expect.objectContaining({
          status: EmailStatus.SENT,
          attempts: 1,
          lastError: null
        })
      })
    );
  });

  it('records FAILED status without throwing when Resend rejects sender (422)', async () => {
    const prisma = makePrisma();
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 422,
      text: async () => '{"message":"Invalid `from` field."}'
    }) as unknown as typeof fetch;

    const service = new EmailService(makeConfig(), prisma as never);
    const result = await service.deliver({
      to: 'student@adityauniversity.in',
      subject: 'Registration Confirmed',
      text: 'Hello student',
      template: 'registration_confirmation'
    });

    expect(result.status).toBe(EmailStatus.FAILED);
    expect(prisma.emailDeliveryLog.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'log-1' },
        data: expect.objectContaining({
          status: EmailStatus.FAILED,
          attempts: 1,
          lastError: expect.stringContaining('Resend rejected email (422)')
        })
      })
    );
  });

  it('retries failed logs up to max 3 attempts and updates SENT on recovery', async () => {
    const prisma = makePrisma();
    prisma.emailDeliveryLog.findMany.mockResolvedValue([
      {
        id: 'log-failed-1',
        recipient: 'student@adityauniversity.in',
        subject: 'Registration Confirmed',
        payload: { text: 'Hello student' },
        attempts: 1
      }
    ]);

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200
    }) as unknown as typeof fetch;

    const service = new EmailService(makeConfig(), prisma as never);
    const summary = await service.retryFailed(25);

    expect(summary).toEqual({ attempted: 1, succeeded: 1, failed: 0 });
    expect(prisma.emailDeliveryLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          attempts: { lt: 3 }
        })
      })
    );
    expect(prisma.emailDeliveryLog.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'log-failed-1' },
        data: expect.objectContaining({
          status: EmailStatus.SENT,
          attempts: 2,
          lastError: null
        })
      })
    );
  });
});
