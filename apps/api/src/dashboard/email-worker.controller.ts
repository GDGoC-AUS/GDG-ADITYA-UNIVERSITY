import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  ServiceUnavailableException,
  UnauthorizedException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import * as crypto from 'crypto';
import { EmailWorkerService } from '../auth/email-worker.service';

@ApiTags('Internal')
@Controller('internal/email-worker')
export class EmailWorkerController {
  constructor(
    private readonly configService: ConfigService,
    private readonly workerService: EmailWorkerService
  ) {}

  @Post('run')
  @HttpCode(HttpStatus.OK)
  async runWorker(
    @Headers('x-worker-secret') workerSecretHeader: string | undefined,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body?: { runOutbox?: boolean; runReminders?: boolean; limit?: number }
  ) {
    const expected = this.configService.get<string>('emailWorkerSecret');
    if (!expected) {
      throw new ServiceUnavailableException('EMAIL_WORKER_SECRET is not configured');
    }

    const bearer =
      authHeader && authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : undefined;
    const provided = (workerSecretHeader || bearer || '').trim();
    if (!provided || !this.constantTimeEqual(provided, expected)) {
      throw new UnauthorizedException('Invalid worker secret');
    }

    return this.workerService.run({
      runOutbox: body?.runOutbox,
      runReminders: body?.runReminders,
      limit: typeof body?.limit === 'number' ? body.limit : undefined
    });
  }

  private constantTimeEqual(a: string, b: string): boolean {
    const hashA = crypto.createHash('sha256').update(a).digest();
    const hashB = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(hashA, hashB);
  }
}
