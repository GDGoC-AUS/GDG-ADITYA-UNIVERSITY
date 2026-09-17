import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log:
        process.env.NODE_ENV === 'development'
          ? [
              { emit: 'stdout', level: 'warn' },
              { emit: 'stdout', level: 'error' }
            ]
          : [{ emit: 'stdout', level: 'error' }]
    });
  }

  async onModuleInit(): Promise<void> {
    if (process.env.DATABASE_URL) {
      try {
        await this.$connect();
        this.logger.log('✅ Connected to PostgreSQL via Prisma Client');
      } catch (error) {
        this.logger.warn(`⚠️ Could not connect to PostgreSQL on init: ${(error as Error).message}`);
      }
    } else {
      this.logger.warn('⚠️ DATABASE_URL is not set. Prisma running in disconnected mode.');
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log('Prisma client disconnected gracefully.');
  }

  /**
   * Health check utility to test active database connectivity
   */
  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
