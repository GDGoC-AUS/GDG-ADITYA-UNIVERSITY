import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { EmailService } from '../auth/email.service';
import { RuntimeMetricsService } from '../common/metrics/runtime-metrics.service';
import { DashboardService } from './dashboard.service';

describe('RuntimeMetricsService', () => {
  it('computes p50/p95 latencies, error counts, and bounded recent exceptions', () => {
    const metrics = new RuntimeMetricsService();
    for (let i = 1; i <= 20; i += 1) {
      metrics.recordRequest(i === 20 ? 500 : i === 19 ? 429 : 200, i * 10);
    }
    metrics.recordException({
      method: 'GET',
      path: '/api/v1/events',
      statusCode: 500,
      message: 'Boom'
    });

    const snap = metrics.snapshot();
    expect(snap.totalRequests).toBe(20);
    expect(snap.error5xx).toBe(1);
    expect(snap.rateLimitEvents).toBe(1);
    expect(snap.latencyMs.p50).toBe(100);
    expect(snap.latencyMs.p95).toBe(190);
    expect(snap.recentExceptions).toHaveLength(1);
  });
});

describe('EmailService webhook signature verification', () => {
  it('accepts valid Svix HMAC signatures and rejects tampered or stale payloads', () => {
    const rawSecret = crypto.randomBytes(24).toString('base64');
    const config = {
      get: (k: string) => {
        if (k === 'resendWebhookSecret') return `whsec_${rawSecret}`;
        return undefined;
      }
    } as unknown as ConfigService;

    const service = new EmailService(config);
    const body = JSON.stringify({ type: 'email.bounced', data: { email_id: 'msg-1' } });
    const svixId = 'msg_test_1';
    const svixTimestamp = String(Math.floor(Date.now() / 1000));
    const sig = crypto
      .createHmac('sha256', Buffer.from(rawSecret, 'base64'))
      .update(`${svixId}.${svixTimestamp}.${body}`)
      .digest('base64');

    expect(
      service.verifyWebhookSignature(body, {
        'svix-id': svixId,
        'svix-timestamp': svixTimestamp,
        'svix-signature': `v1,${sig}`
      })
    ).toBe(true);

    expect(
      service.verifyWebhookSignature(`${body} `, {
        'svix-id': svixId,
        'svix-timestamp': svixTimestamp,
        'svix-signature': `v1,${sig}`
      })
    ).toBe(false);

    expect(
      service.verifyWebhookSignature(body, {
        'svix-id': svixId,
        'svix-timestamp': String(Math.floor(Date.now() / 1000) - 600),
        'svix-signature': `v1,${sig}`
      })
    ).toBe(false);
  });
});

describe('DashboardService.getOperations', () => {
  it('reports not_verified backup status honestly when no drill row exists', async () => {
    const sqlMock = jest.fn(async (strings: TemplateStringsArray) => {
      const q = strings.join(' ');
      if (q.includes('FROM site_settings')) return [];
      if (q.includes('FROM email_delivery_logs'))
        return [{ sent: 5, failed: 1, pending: 0, retryable: 1, lastSentAt: null }];
      if (q.includes('failedLogins24h')) return [{ failedLogins24h: 2, activeSessions: 1 }];
      if (q.includes('FROM users WHERE archived_at'))
        return [
          {
            users: 2,
            events: 1,
            registrations: 3,
            projects: 0,
            articles: 0,
            announcements: 0,
            contactMessages: 1
          }
        ];
      return [];
    });
    const db = {
      sql: sqlMock,
      ping: jest.fn().mockResolvedValue(true),
      getPoolMetadata: jest.fn().mockReturnValue({ max: 10, sslEnabled: true, prepare: true })
    };
    const audit = { recent: jest.fn().mockResolvedValue([]) };
    const email = {
      getProviderSummary: jest.fn().mockReturnValue({
        configured: true,
        senderConfigured: true,
        senderAddress: 'onboarding@resend.dev',
        isTestSender: true,
        webhookConfigured: false,
        supportEmail: 'gdgaus.support@gmail.com',
        adminEmail: 'gdgaus.admin@gmail.com',
        replyTo: 'gdgaus.support@gmail.com'
      })
    };
    const storage = {
      getStatus: jest.fn().mockReturnValue({
        provider: 's3',
        configured: true,
        s3Configured: true,
        supabaseConfigured: true,
        buckets: {
          userPrivate: { name: 'user-private' },
          appMedia: { name: 'event-media' }
        }
      }),
      getAggregateUsageBytes: jest.fn().mockResolvedValue(1024)
    };
    const metrics = new RuntimeMetricsService();

    const service = new DashboardService(
      db as never,
      audit as never,
      email as never,
      storage as never,
      metrics
    );

    const ops = await service.getOperations();
    expect(ops.database.status).toBe('healthy');
    expect(ops.email.status).toBe('warning');
    expect(ops.backup.status).toBe('not_verified');
    expect(ops.storage.privateBucket.usedBytes).toBe(1024);
  });
});
