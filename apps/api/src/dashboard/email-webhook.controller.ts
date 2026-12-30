import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { EmailService } from '../auth/email.service';

@ApiTags('Webhooks')
@Controller('webhooks')
export class EmailWebhookController {
  constructor(private readonly emailService: EmailService) {}

  @Post('resend')
  @HttpCode(HttpStatus.OK)
  async handleResendWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers() headers: Record<string, string | undefined>,
    @Body() body: { type?: string; data?: { email_id?: string; reason?: string } }
  ) {
    if (!this.emailService.getProviderSummary().webhookConfigured) {
      throw new ServiceUnavailableException('Resend webhook secret is not configured');
    }

    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body ?? {});
    const valid = this.emailService.verifyWebhookSignature(rawBody, headers);
    if (!valid) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    await this.emailService.recordWebhookEvent(
      body?.type || '',
      body?.data?.email_id,
      body?.data?.reason
    );
    return { received: true };
  }
}
