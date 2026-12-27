import { ConfigService } from '@nestjs/config';
import { EmailStatus } from '@gdg/types';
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

  function makeDb() {
    const sql = jest.fn().mockResolvedValue([]);
    return {
      isConfigured: true,
      sql,
      json: jest.fn((v: unknown) => v)
    };
  }

  it('persists PENDING log and marks SENT when Resend accepts email', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([{ id: 'log-1' }])
      .mockResolvedValueOnce([]);

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 're_msg_123' })
    }) as unknown as typeof fetch;

    const service = new EmailService(makeConfig(), db as never);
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
    expect(db.sql).toHaveBeenCalledTimes(2);
    expect(db.sql.mock.calls[1].slice(1)).toEqual([
      EmailStatus.SENT,
      1,
      null,
      { providerMessageId: 're_msg_123' },
      true,
      'log-1'
    ]);
  });

  it('records FAILED status without throwing when Resend rejects sender (422)', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([{ id: 'log-1' }])
      .mockResolvedValueOnce([]);

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 422,
      text: async () => '{"message":"Invalid `from` field."}'
    }) as unknown as typeof fetch;

    const service = new EmailService(makeConfig(), db as never);
    const result = await service.deliver({
      to: 'student@adityauniversity.in',
      subject: 'Registration Confirmed',
      text: 'Hello student',
      template: 'registration_confirmation'
    });

    expect(result.status).toBe(EmailStatus.FAILED);
    const updateParams = db.sql.mock.calls[1].slice(1);
    expect(updateParams[0]).toBe(EmailStatus.FAILED);
    expect(updateParams[1]).toBe(1);
    expect(String(updateParams[2])).toContain('Resend rejected email (422)');
  });

  it('retries failed logs up to max 3 attempts and updates SENT on recovery', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([
        {
          id: 'log-failed-1',
          recipient: 'student@adityauniversity.in',
          subject: 'Registration Confirmed',
          payload: { text: 'Hello student' },
          attempts: 1
        }
      ])
      .mockResolvedValueOnce([]);

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200
    }) as unknown as typeof fetch;

    const service = new EmailService(makeConfig(), db as never);
    const summary = await service.retryFailed(25);

    expect(summary).toEqual({ attempted: 1, succeeded: 1, failed: 0 });
    expect(db.sql.mock.calls[1].slice(1)).toEqual([
      EmailStatus.SENT,
      2,
      null,
      true,
      'log-failed-1'
    ]);
  });
});
