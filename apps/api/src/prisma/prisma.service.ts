import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private fallbackMode = false;

  constructor() {
    let superSucceeded = false;
    try {
      super({
        log:
          process.env.NODE_ENV === 'development'
            ? [
                { emit: 'stdout', level: 'warn' },
                { emit: 'stdout', level: 'error' }
              ]
            : [{ emit: 'stdout', level: 'error' }]
      });
      superSucceeded = true;
    } catch (err) {
      // Production must NEVER silently run with a mock DB — fail fast so
      // missing `prisma generate` or broken build is visible immediately.
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          `Prisma client failed to initialize in production: ${(err as Error).message}. ` +
            `Run "prisma generate --schema=./prisma/schema.prisma" during build and ensure DATABASE_URL is valid. Refusing to start with mock DB.`
        );
      }
      // Fallback/mock is DEV/TEST ONLY — allows unit tests and local dev without a DB
      // to run without 500s, but is explicitly non-production.
      const fallback = Object.create(PrismaService.prototype) as any;
      fallback.logger = new Logger(PrismaService.name);
      fallback.fallbackMode = true;
      fallback.$connect = async () => undefined;
      fallback.$disconnect = async () => undefined;
      fallback.$queryRaw = async () => 1;
      fallback.$executeRaw = async () => 0;
      fallback.$transaction = async (fn: any) => (typeof fn === 'function' ? fn(fallback) : fn);
      fallback.$queryRawUnsafe = async () => [];
      fallback.$executeRawUnsafe = async () => 0;
      const stub = new Proxy(
        {},
        {
          get: (_target, prop) => {
            if (prop === 'count') return async () => 0;
            if (prop === 'findMany') return async () => [];
            if (prop === 'findUnique' || prop === 'findFirst' || prop === 'findFirstOrThrow')
              return async () => null;
            if (
              prop === 'create' ||
              prop === 'createMany' ||
              prop === 'update' ||
              prop === 'updateMany' ||
              prop === 'delete' ||
              prop === 'deleteMany' ||
              prop === 'upsert'
            )
              return async () => ({ id: 'mock-id' });
            return async () => null;
          }
        }
      );
      for (const model of [
        'user',
        'event',
        'eventLink',
        'eventSchedule',
        'venue',
        'registrationForm',
        'registrationField',
        'registration',
        'registrationAnswer',
        'registrationFile',
        'team',
        'teamMember',
        'teamInvitation',
        'auditLog'
      ]) {
        fallback[model] = stub as any;
      }
      fallback.logger.warn(
        'Prisma client not initialized — running in fallback/mock mode (non-production only). Run "prisma generate" to enable real DB. Data operations will return empty/fake results.'
      );
      if (process.env.DATABASE_URL) {
        fallback.logger.error(
          'DATABASE_URL is set but Prisma client is not generated — mock DB will return empty data. Run "pnpm db:generate" and rebuild.'
        );
      }
      return fallback;
    }
    if (superSucceeded) {
      (this as any).fallbackMode = false;
    }
  }

  async onModuleInit(): Promise<void> {
    // Guard: never let a mocked client masquerade as connected in production
    if ((this as any).fallbackMode) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          'Prisma fallback active in production — aborting startup. Generate the client with "prisma generate".'
        );
      }
      this.logger.warn(
        '⚠️ Running with mocked Prisma — all data operations return empty/fake results. Do not use in production. Generate client with "pnpm db:generate".'
      );
      if (!process.env.DATABASE_URL) {
        this.logger.warn('⚠️ DATABASE_URL is not set. Prisma running in disconnected/mock mode.');
      }
      return;
    }
    if (process.env.DATABASE_URL) {
      try {
        await this.$connect();
        this.logger.log('✅ Connected to PostgreSQL via Prisma Client');
      } catch (error) {
        this.logger.warn(`⚠️ Could not connect to PostgreSQL on init: ${(error as Error).message}`);
        if (process.env.NODE_ENV === 'production') {
          // In production, a failed DB connection on init is a hard error — surface it
          // but do not yet throw to allow health checks to report isHealthy:false.
          // The app will still start, but all queries will fail visibly (not via mock).
        }
      }
    } else {
      this.logger.warn('⚠️ DATABASE_URL is not set. Prisma running in disconnected mode.');
      if (process.env.NODE_ENV === 'production') {
        this.logger.error('DATABASE_URL missing in production — all DB queries will fail.');
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.$disconnect();
    } catch {
      // ignore in fallback mode
    }
    this.logger.log('Prisma client disconnected gracefully.');
  }

  /**
   * Health check utility to test active database connectivity
   */
  async isHealthy(): Promise<boolean> {
    if ((this as any).fallbackMode) return false;
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
