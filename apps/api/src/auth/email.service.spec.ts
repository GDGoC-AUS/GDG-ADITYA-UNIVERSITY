import { ConfigService } from '@nestjs/config';
import { EmailStatus } from '@gdg/types';
import { EmailService, classifyResendError, computeRetryBackoffMinutes } from './email.service';

describe('EmailService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function makeConfig(overrides: Record<string, unknown> = {}) {
    const map: Record<string, unknown> = {
      nodeEnv: 'production',
      resendApiKey: 're_test_key',
      emailFrom: 'GDG on Campus Aditya University <notifications@gdgaus.devs.dev>',
      emailReplyTo: 'gdgaus.support@gmail.com',
      supportEmail: 'gdgaus.support@gmail.com',
      adminEmail: 'gdgaus.admin@gmail.com',
      adminContactEmail: 'gdgaus.admin@gmail.com',
      emailMaxAttempts: 5,
      emailBatchSize: 25,
      siteUrl: 'https://gdgaus.vercel.app',
      ...overrides
    };
    return {
      get: jest.fn((key: string) => map[key])
    } as unknown as ConfigService;
  }

  function makeDb() {
    const sql = jest.fn().mockResolvedValue([]);
    const transactions = { committed: 0, rolledBack: 0 };
    return {
      isConfigured: true,
      sql,
      transactions,
      withTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
        try {
          const result = await fn(sql);
          transactions.committed += 1;
          return result;
        } catch (error) {
          transactions.rolledBack += 1;
          throw error;
        }
      }),
      json: jest.fn((v: unknown) => v)
    };
  }

  it('classifies transient vs permanent Resend errors and computes exponential backoff', () => {
    expect(classifyResendError(429)).toBe('TRANSIENT');
    expect(classifyResendError(500)).toBe('TRANSIENT');
    expect(classifyResendError(503)).toBe('TRANSIENT');
    expect(classifyResendError(408)).toBe('TRANSIENT');
    expect(classifyResendError(409, undefined, 'concurrent_idempotent_requests')).toBe('TRANSIENT');
    expect(classifyResendError(409, undefined, 'idempotency key payload mismatch')).toBe(
      'PERMANENT'
    );
    expect(classifyResendError(undefined, new Error('ECONNRESET'))).toBe('TRANSIENT');
    expect(classifyResendError(400)).toBe('PERMANENT');
    expect(classifyResendError(401)).toBe('PERMANENT');
    expect(classifyResendError(403)).toBe('PERMANENT');
    expect(classifyResendError(422)).toBe('PERMANENT');

    expect(computeRetryBackoffMinutes(1)).toBe(1);
    expect(computeRetryBackoffMinutes(2)).toBe(5);
    expect(computeRetryBackoffMinutes(3)).toBe(15);
    expect(computeRetryBackoffMinutes(4)).toBe(60);
    expect(computeRetryBackoffMinutes(5)).toBe(240);
  });

  it('persists PENDING log and marks SENT (accepted) when Resend accepts email', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([{ id: 'log-1' }]) // INSERT
      .mockResolvedValueOnce([]); // UPDATE accepted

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
    const fetchBody = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(fetchBody.to).toEqual(['student@adityauniversity.in']);
    expect(fetchBody.cc).toBeUndefined();
    expect(fetchBody.bcc).toBeUndefined();
    expect(fetchBody.reply_to).toBe('gdgaus.support@gmail.com');
  });

  it('dead-letters permanent provider failure (422) without retrying', async () => {
    const db = makeDb();
    db.sql.mockResolvedValueOnce([{ id: 'log-1' }]).mockResolvedValueOnce([]);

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
    expect(updateParams[0]).toBe(EmailStatus.DEAD_LETTER);
    expect(updateParams[5]).toBe('PERMANENT');
    expect(String(updateParams[2])).toContain('Resend rejected email (422)');
  });

  it('retries temporary Resend failure (503) with exponential backoff in outbox worker', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([
        {
          id: 'outbox-1',
          recipient: 'student@adityauniversity.in',
          subject: 'Reminder',
          template: 'event_reminder',
          payload: {},
          attempts: 1,
          maxAttempts: 5,
          idempotencyKey: 'reminder:evt:24h:reg',
          replyTo: 'gdgaus.support@gmail.com',
          htmlBody: '<p>Hi</p>',
          textBody: 'Hi',
          sensitive: false
        }
      ])
      .mockResolvedValueOnce([]);

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      text: async () => 'Service unavailable'
    }) as unknown as typeof fetch;

    const service = new EmailService(makeConfig(), db as never);
    const summary = await service.processOutboxBatch(10, 'worker-test');

    expect(summary).toEqual({
      claimed: 1,
      accepted: 0,
      retried: 1,
      deadLettered: 0,
      skippedConfig: 0
    });
    const updateQuery = db.sql.mock.calls[1][0].join(' ');
    expect(updateQuery).toContain('next_attempt_at');
    expect(db.sql.mock.calls[1].slice(1)[0]).toBe(EmailStatus.FAILED);
    expect(db.sql.mock.calls[1].slice(1)[1]).toBe(2);
  });

  it('dead-letters job after reaching maxAttempts on transient failures', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([
        {
          id: 'outbox-final',
          recipient: 'student@adityauniversity.in',
          subject: 'Reminder',
          template: 'event_reminder',
          payload: {},
          attempts: 4,
          maxAttempts: 5,
          idempotencyKey: 'reminder:evt:24h:reg',
          replyTo: null,
          htmlBody: '<p>Hi</p>',
          textBody: 'Hi',
          sensitive: false
        }
      ])
      .mockResolvedValueOnce([]);

    global.fetch = jest.fn().mockRejectedValue(new Error('network timeout')) as typeof fetch;

    const service = new EmailService(makeConfig(), db as never);
    const summary = await service.processOutboxBatch(10, 'worker-test');

    expect(summary.deadLettered).toBe(1);
    const updateParams = db.sql.mock.calls[1].slice(1);
    expect(updateParams[0]).toBe(EmailStatus.DEAD_LETTER);
    expect(updateParams[1]).toBe(5);
  });

  it('retries failed logs via retryFailed() and updates SENT on recovery', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([
        {
          id: 'log-failed-1',
          recipient: 'student@adityauniversity.in',
          subject: 'Registration Confirmed',
          template: 'registration_confirmation',
          payload: { text: 'Hello student' },
          attempts: 1,
          maxAttempts: 5,
          idempotencyKey: 'reg:1:registration_confirmation',
          replyTo: null,
          htmlBody: '<p>Hello student</p>',
          textBody: 'Hello student',
          sensitive: true
        }
      ])
      .mockResolvedValueOnce([]);

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 're_retry_1' })
    }) as unknown as typeof fetch;

    const service = new EmailService(makeConfig(), db as never);
    const summary = await service.retryFailed(25);

    expect(summary).toEqual({ attempted: 1, succeeded: 1, failed: 0 });
    expect(db.sql.mock.calls[1].slice(1)[0]).toBe(EmailStatus.SENT);
    // sensitive flag is true so bodies are cleared on acceptance
    expect(db.sql.mock.calls[1].slice(1)[5]).toBe(true);
    expect(db.sql.mock.calls[1].slice(1)[6]).toBe(true);
  });

  it('does not make provider-accepted delivery_delayed emails eligible for resubmission', async () => {
    const db = makeDb();
    const service = new EmailService(makeConfig(), db as never);
    global.fetch = jest.fn() as unknown as typeof fetch;

    await service.recordWebhookEvent('email.delivery_delayed', 're_accepted', 'provider delay');
    const delayedUpdate = db.sql.mock.calls[0][0].join(' ');
    expect(delayedUpdate).toContain('provider_message_id IS NOT NULL');
    expect(delayedUpdate).toContain('next_attempt_at');

    db.sql.mockResolvedValueOnce([]);
    await service.processOutboxBatch(10, 'worker-test');
    const claimQuery = db.sql.mock.calls[1][0].join(' ');
    expect(claimQuery).toContain('provider_message_id IS NULL');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('handles missing Resend configuration in production by deferring queued jobs safely', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([
        {
          id: 'log-cfg-1',
          recipient: 'student@adityauniversity.in',
          subject: 'Hello',
          template: 'notification',
          payload: {},
          attempts: 0,
          maxAttempts: 5,
          idempotencyKey: null,
          replyTo: null,
          htmlBody: null,
          textBody: 'Hello',
          sensitive: false
        }
      ])
      .mockResolvedValueOnce([]);

    const service = new EmailService(
      makeConfig({ resendApiKey: undefined, emailFrom: undefined }),
      db as never
    );
    const summary = await service.processOutboxBatch(10);
    expect(summary).toEqual({
      claimed: 1,
      accepted: 0,
      retried: 0,
      deadLettered: 0,
      skippedConfig: 1
    });
  });

  it('deduplicates enqueue by idempotency key and rejects invalid email addresses', async () => {
    const db = makeDb();
    const service = new EmailService(makeConfig(), db as never);

    const invalid = await service.enqueue({
      to: 'not-an-email\r\nbcc:evil@example.com',
      subject: 'Test',
      text: 'Hello',
      template: 'notification'
    });
    expect(invalid).toEqual({ enqueued: false, duplicate: false, invalidRecipient: true });
    expect(db.sql).not.toHaveBeenCalled();

    db.sql.mockResolvedValueOnce([]); // ON CONFLICT DO NOTHING returned 0 rows
    const dup = await service.enqueue({
      to: 'student@adityauniversity.in',
      subject: 'Test',
      text: 'Hello',
      template: 'registration_confirmation',
      idempotencyKey: 'reg:123:registration_confirmation'
    });
    expect(dup).toEqual({ enqueued: false, duplicate: true });
  });

  it('deduplicates webhook events by svix-id and updates bounce/complaint/delivered states', async () => {
    const db = makeDb();
    const service = new EmailService(makeConfig(), db as never);

    // First delivery of svix_1 inserts dedup row, updates log, marks processed
    db.sql
      .mockResolvedValueOnce([{ id: 'wh-1' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const delivered = await service.recordWebhookEvent('email.delivered', 're_1', undefined, {
      svixId: 'svix_1'
    });
    expect(delivered).toEqual({ processed: true, duplicate: false });

    // Duplicate delivery of svix_1 returns early without updating log
    db.sql.mockResolvedValueOnce([]);
    const duplicate = await service.recordWebhookEvent('email.delivered', 're_1', undefined, {
      svixId: 'svix_1'
    });
    expect(duplicate).toEqual({ processed: false, duplicate: true });

    // Bounce sets BOUNCED + PERMANENT + clears next_attempt_at
    db.sql
      .mockResolvedValueOnce([{ id: 'wh-2' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const bounced = await service.recordWebhookEvent('email.bounced', 're_2', 'Hard bounce', {
      svixId: 'svix_2'
    });
    expect(bounced).toEqual({ processed: true, duplicate: false });
    const bounceQuery = db.sql.mock.calls[5][0].join(' ');
    expect(bounceQuery).toContain("delivery_status = 'bounced'");
    expect(bounceQuery).toContain('next_attempt_at = NULL');

    // Complaint sets COMPLAINED + PERMANENT
    db.sql
      .mockResolvedValueOnce([{ id: 'wh-3' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const complained = await service.recordWebhookEvent('email.complained', 're_3', 'Spam', {
      svixId: 'svix_3'
    });
    expect(complained).toEqual({ processed: true, duplicate: false });
    expect(db.sql.mock.calls[8][0].join(' ')).toContain("delivery_status = 'complained'");
  });

  it('rolls back the dedup marker when delivery-status processing fails', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([{ id: 'wh-failed' }])
      .mockRejectedValueOnce(new Error('temporary database outage'));
    const service = new EmailService(makeConfig(), db as never);

    await expect(
      service.recordWebhookEvent('email.delivered', 're_failed', undefined, {
        svixId: 'svix_failed'
      })
    ).rejects.toThrow('temporary database outage');
    expect(db.transactions).toEqual({ committed: 0, rolledBack: 1 });
    expect(db.withTransaction).toHaveBeenCalledTimes(1);
  });

  it('does not process a supported webhook when no delivery row matches', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([{ id: 'wh-no-match' }])
      .mockResolvedValueOnce(Object.assign([], { count: 0 }));
    const service = new EmailService(makeConfig(), db as never);

    await expect(
      service.recordWebhookEvent('email.delivered', 're_missing', undefined, {
        svixId: 'svix_no_match'
      })
    ).rejects.toThrow('No email delivery record matched');
    expect(db.transactions).toEqual({ committed: 0, rolledBack: 1 });
  });

  it('rolls back the entire transaction when processed_at update fails', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([{ id: 'wh-marker-failed' }])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('processed marker outage'));
    const service = new EmailService(makeConfig(), db as never);

    await expect(
      service.recordWebhookEvent('email.delivered', 're_marker_failed', undefined, {
        svixId: 'svix_marker_failed'
      })
    ).rejects.toThrow('processed marker outage');
    expect(db.transactions).toEqual({ committed: 0, rolledBack: 1 });
  });

  it('successfully retries after a failed transaction', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([{ id: 'wh-retry' }])
      .mockRejectedValueOnce(new Error('temporary outage'))
      .mockResolvedValueOnce([{ id: 'wh-retry-2' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const service = new EmailService(makeConfig(), db as never);

    await expect(
      service.recordWebhookEvent('email.delivered', 're_retry', undefined, { svixId: 'svix_retry' })
    ).rejects.toThrow('temporary outage');
    await expect(
      service.recordWebhookEvent('email.delivered', 're_retry', undefined, { svixId: 'svix_retry' })
    ).resolves.toEqual({ processed: true, duplicate: false });
    expect(db.transactions).toEqual({ committed: 1, rolledBack: 1 });
  });

  it('commits delivery update and processed marker together', async () => {
    const db = makeDb();
    db.sql
      .mockResolvedValueOnce([{ id: 'wh-commit' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const service = new EmailService(makeConfig(), db as never);

    await expect(
      service.recordWebhookEvent('email.delivered', 're_commit', undefined, {
        svixId: 'svix_commit'
      })
    ).resolves.toEqual({ processed: true, duplicate: false });
    expect(db.transactions).toEqual({ committed: 1, rolledBack: 0 });
    expect(db.sql).toHaveBeenCalledTimes(3);
  });

  it('acknowledges already processed events as duplicates without reapplying them', async () => {
    const db = makeDb();
    db.sql.mockResolvedValueOnce([]);
    const service = new EmailService(makeConfig(), db as never);

    await expect(
      service.recordWebhookEvent('email.delivered', 're_duplicate', undefined, {
        svixId: 'svix_processed'
      })
    ).resolves.toEqual({ processed: false, duplicate: true });
    expect(db.sql).toHaveBeenCalledTimes(1);
    expect(db.transactions).toEqual({ committed: 1, rolledBack: 0 });
  });

  it('serializes concurrent deliveries so one transaction processes and one deduplicates', async () => {
    const db = makeDb();
    let firstInsertStarted!: () => void;
    const firstInsert = new Promise<void>((resolve) => {
      firstInsertStarted = resolve;
    });
    let insertCount = 0;
    let transactionTail = Promise.resolve();
    const tx = jest.fn(
      async <T>(strings: TemplateStringsArray, ..._values: unknown[]): Promise<T[]> => {
        if (strings.join(' ').includes('INSERT INTO email_webhook_events')) {
          insertCount += 1;
          if (insertCount === 1) {
            firstInsertStarted();
            await new Promise((resolve) => setTimeout(resolve, 5));
            return [{ id: 'wh-concurrent' }] as T[];
          }
          return [] as T[];
        }
        return [] as T[];
      }
    );
    db.withTransaction = jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      const previous = transactionTail;
      let release!: () => void;
      transactionTail = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        return await fn(tx);
      } finally {
        release();
      }
    });
    const service = new EmailService(makeConfig(), db as never);

    const first = service.recordWebhookEvent('email.delivered', 're_concurrent', undefined, {
      svixId: 'svix_concurrent'
    });
    await firstInsert;
    const second = service.recordWebhookEvent('email.delivered', 're_concurrent', undefined, {
      svixId: 'svix_concurrent'
    });
    await expect(second).resolves.toEqual({ processed: false, duplicate: true });
    await expect(first).resolves.toEqual({ processed: true, duplicate: false });
    expect(insertCount).toBe(2);
  });
});
