import { ServiceUnavailableException } from '@nestjs/common';
import { EmailWebhookController } from './email-webhook.controller';

describe('EmailWebhookController', () => {
  it('returns a retryable 5xx when webhook processing fails', async () => {
    const emailService = {
      getProviderSummary: () => ({ webhookConfigured: true }),
      verifyWebhookSignature: () => true,
      recordWebhookEvent: jest.fn().mockRejectedValue(new Error('database outage'))
    };
    const controller = new EmailWebhookController(emailService as never);

    await expect(
      controller.handleResendWebhook(
        { rawBody: Buffer.from('{"type":"email.delivered"}') } as never,
        {
          'svix-id': 'svix-1',
          'svix-timestamp': '1',
          'svix-signature': 'v1,signature'
        },
        { type: 'email.delivered', data: { email_id: 're_1' } }
      )
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
