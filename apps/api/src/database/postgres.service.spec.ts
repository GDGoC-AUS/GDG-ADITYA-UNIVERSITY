import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  ServiceUnavailableException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { validate } from '../config/env.validation';
import { formatSafeDatabaseError, mapPostgresError } from './postgres.errors';
import { PostgresService, resolvePostgresPoolConfig } from './postgres.service';

describe('resolvePostgresPoolConfig', () => {
  it('enables SSL by default for Supabase direct and pooler hosts', () => {
    const direct = resolvePostgresPoolConfig(
      'postgresql://user:pass@db.tduospgqbxmfaulpxeot.supabase.co:5432/postgres'
    );
    expect(direct.ssl).toBe('require');
    expect(direct.prepare).toBe(true);
    expect(direct.max).toBe(10);

    const pooler = resolvePostgresPoolConfig(
      'postgresql://user:pass@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres',
      { poolMax: 8, connectTimeoutSeconds: 15, idleTimeoutSeconds: 30 }
    );
    expect(pooler.ssl).toBe('require');
    expect(pooler.max).toBe(8);
    expect(pooler.connectTimeout).toBe(15);
    expect(pooler.idleTimeout).toBe(30);
  });

  it('disables SSL only for local development hosts when unset', () => {
    const localDev = resolvePostgresPoolConfig('postgresql://postgres:postgres@localhost:5432/db', {
      nodeEnv: 'development'
    });
    expect(localDev.ssl).toBe(false);

    const localProd = resolvePostgresPoolConfig(
      'postgresql://postgres:postgres@localhost:5432/db',
      { nodeEnv: 'production' }
    );
    expect(localProd.ssl).toBe('require');
  });

  it('refuses to disable TLS for hosted PostgreSQL in production', () => {
    expect(() =>
      resolvePostgresPoolConfig(
        'postgresql://user:pass@db.tduospgqbxmfaulpxeot.supabase.co:5432/postgres',
        { nodeEnv: 'production', sslMode: 'disable' }
      )
    ).toThrow('Refusing to disable TLS');
  });

  it('supports explicit SSL disable (non-prod) and verify-full modes', () => {
    const disabled = resolvePostgresPoolConfig(
      'postgresql://user:pass@db.example.com:5432/postgres',
      { nodeEnv: 'development', sslMode: 'disable' }
    );
    expect(disabled.ssl).toBe(false);

    const strict = resolvePostgresPoolConfig(
      'postgresql://user:pass@db.example.com:5432/postgres',
      { nodeEnv: 'production', sslMode: 'verify-full' }
    );
    expect(strict.ssl).toEqual({ rejectUnauthorized: true });
  });

  it('clamps pool max between 1 and 50', () => {
    expect(
      resolvePostgresPoolConfig('postgresql://user:pass@host:5432/db', { poolMax: 0 }).max
    ).toBe(1);
    expect(
      resolvePostgresPoolConfig('postgresql://user:pass@host:5432/db', { poolMax: 500 }).max
    ).toBe(50);
  });
});

describe('mapPostgresError', () => {
  it('maps unique violation (23505) to ConflictException', () => {
    const err = mapPostgresError({ code: '23505' }, { uniqueMessage: 'Already registered' });
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.message).toBe('Already registered');
  });

  it('maps foreign key (23503), not-null (23502), invalid syntax (22P02), and check (23514) to BadRequestException', () => {
    expect(mapPostgresError({ code: '23503' })).toBeInstanceOf(BadRequestException);
    expect(mapPostgresError({ code: '23502' })).toBeInstanceOf(BadRequestException);
    expect(mapPostgresError({ code: '22P02' })).toBeInstanceOf(BadRequestException);
    expect(mapPostgresError({ code: '23514' })).toBeInstanceOf(BadRequestException);
  });

  it('maps serialization failure (40001) and deadlock (40P01) to ConflictException', () => {
    expect(mapPostgresError({ code: '40001' })).toBeInstanceOf(ConflictException);
    expect(mapPostgresError({ code: '40P01' })).toBeInstanceOf(ConflictException);
  });

  it('maps connection/auth/pool exhaustion codes to ServiceUnavailableException and unknown codes safely', () => {
    expect(mapPostgresError({ code: '53300' })).toBeInstanceOf(ServiceUnavailableException);
    expect(mapPostgresError({ code: '28P01' })).toBeInstanceOf(ServiceUnavailableException);
    expect(mapPostgresError({ code: 'ECONNREFUSED' })).toBeInstanceOf(ServiceUnavailableException);
    expect(mapPostgresError({ code: '99999', message: 'secret detail' })).toBeInstanceOf(
      InternalServerErrorException
    );
  });

  it('redacts connection strings and auth details in formatSafeDatabaseError', () => {
    expect(formatSafeDatabaseError({ code: '28P01', message: 'password failed for user x' })).toBe(
      'PostgreSQL authentication error (code=28P01)'
    );
    expect(
      formatSafeDatabaseError(new Error('Failed postgresql://admin:supersecret@host/db'))
    ).toBe('Failed postgresql://[REDACTED]');
  });
});

describe('PostgresService', () => {
  it('skips initialization when DATABASE_URL is missing and throws cleanly if accessed', async () => {
    const config = {
      get: jest.fn(() => undefined)
    } as unknown as ConfigService;

    const service = new PostgresService(config);
    expect(service.isConfigured).toBe(false);
    await service.onModuleInit();
    expect(() => service.sql).toThrow('PostgresService is not initialized');
    await service.onModuleDestroy();
  });

  it('delegates withTransaction to sql.begin and propagates rollback on error', async () => {
    const config = { get: jest.fn(() => undefined) } as unknown as ConfigService;
    const service = new PostgresService(config);
    const mockTx = { mocked: true };
    const begin = jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockTx));
    (service as unknown as { client: { begin: typeof begin } }).client = { begin };

    const result = await service.withTransaction(async (tx) => {
      expect(tx).toBe(mockTx);
      return 'committed';
    });
    expect(result).toBe('committed');
    expect(begin).toHaveBeenCalledTimes(1);

    await expect(
      service.withTransaction(async () => {
        throw new Error('force rollback');
      })
    ).rejects.toThrow('force rollback');
  });

  it('closes pool gracefully on onModuleDestroy and clears client reference', async () => {
    const config = { get: jest.fn(() => undefined) } as unknown as ConfigService;
    const service = new PostgresService(config);
    const end = jest.fn().mockResolvedValue(undefined);
    (service as unknown as { client: { end: typeof end } }).client = { end };

    await service.onModuleDestroy();
    expect(end).toHaveBeenCalledWith({ timeout: 5 });
    expect(() => service.sql).toThrow('PostgresService is not initialized');
  });
});

describe('Environment database config validation', () => {
  it('requires DATABASE_URL in production and rejects invalid URLs', () => {
    expect(() => validate({ NODE_ENV: 'production' })).toThrow(
      'DATABASE_URL is required in production'
    );
    expect(() => validate({ NODE_ENV: 'development', DATABASE_URL: 'not-a-url' })).toThrow(
      'must be a valid PostgreSQL URL'
    );
    expect(() =>
      validate({ NODE_ENV: 'development', DATABASE_URL: 'http://localhost:5432/db' })
    ).toThrow('must use postgres:// or postgresql://');
  });

  it('rejects DB_SSL=disable for hosted PostgreSQL in production', () => {
    expect(() =>
      validate({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@db.tduospgqbxmfaulpxeot.supabase.co:5432/postgres',
        DB_SSL: 'disable'
      })
    ).toThrow('DB_SSL cannot be disabled');
  });

  it('accepts valid Supabase PostgreSQL production config', () => {
    const validated = validate({
      NODE_ENV: 'production',
      DATABASE_URL:
        'postgresql://user:pass@db.tduospgqbxmfaulpxeot.supabase.co:5432/postgres?sslmode=require',
      COOKIE_SECURE: 'true',
      CORS_ORIGINS: 'https://gdg.example',
      NEXT_PUBLIC_SITE_URL: 'https://gdg.example',
      DB_POOL_MAX: 10,
      DB_IDLE_TIMEOUT_SECONDS: 20,
      DB_CONNECT_TIMEOUT_SECONDS: 10
    });
    expect(validated.DB_POOL_MAX).toBe(10);
    expect(validated.DB_IDLE_TIMEOUT_SECONDS).toBe(20);
  });
});
