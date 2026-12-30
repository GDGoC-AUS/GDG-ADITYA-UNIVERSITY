import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import postgres = require('postgres');
import type { Options, Sql, TransactionSql } from 'postgres';
import { formatSafeDatabaseError } from './postgres.errors';

export type PostgresClient = Sql;
export type PostgresTransaction = TransactionSql;

export interface DatabasePoolConfig {
  max: number;
  idleTimeout: number;
  connectTimeout: number;
  ssl: Options<Record<string, postgres.PostgresType>>['ssl'];
  prepare: boolean;
}

export function isLocalDatabaseHost(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    const hostname = parsed.hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return (
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1') ||
      connectionString.includes('::1')
    );
  }
}

export function resolvePostgresPoolConfig(
  connectionString: string,
  overrides: {
    nodeEnv?: string;
    poolMax?: number;
    idleTimeoutSeconds?: number;
    connectTimeoutSeconds?: number;
    sslMode?: string;
    prepare?: boolean;
  } = {}
): DatabasePoolConfig {
  const isLocal = isLocalDatabaseHost(connectionString);
  const isProduction = overrides.nodeEnv === 'production';
  const rawSsl = (overrides.sslMode || '').trim().toLowerCase();
  let ssl: Options<Record<string, postgres.PostgresType>>['ssl'];

  if (rawSsl === 'disable' || rawSsl === 'false') {
    if (isProduction && !isLocal) {
      throw new Error(
        'Refusing to disable TLS for a hosted PostgreSQL connection in production (DB_SSL=disable).'
      );
    }
    ssl = false;
  } else if (rawSsl === 'verify-full') {
    ssl = { rejectUnauthorized: true };
  } else if (rawSsl === 'require' || rawSsl === 'true') {
    ssl = 'require';
  } else {
    // Hosted PostgreSQL (Supabase direct & Session Pooler) always requires TLS.
    ssl = isLocal && !isProduction ? false : 'require';
  }

  return {
    max: Math.max(1, Math.min(overrides.poolMax ?? 10, 50)),
    idleTimeout: Math.max(5, overrides.idleTimeoutSeconds ?? 20),
    connectTimeout: Math.max(2, overrides.connectTimeoutSeconds ?? 10),
    ssl,
    prepare: overrides.prepare ?? true
  };
}

/**
 * Centralized Postgres.js database provider managed by NestJS DI.
 *
 * Uses one shared connection pool per API process and supports:
 * - Supabase direct IPv6 connections (`db.<ref>.supabase.co:5432`)
 * - Supabase Session Pooler IPv4 connections (`*.pooler.supabase.com:5432`)
 * - Parameterized tagged-template queries (`sql`)
 * - Atomic transactions (`withTransaction`)
 * - Graceful shutdown on SIGTERM / NestJS destroy
 */
@Injectable()
export class PostgresService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PostgresService.name);
  private client: PostgresClient | null = null;
  private poolMeta: {
    max: number;
    idleTimeout: number;
    connectTimeout: number;
    sslEnabled: boolean;
    prepare: boolean;
  } | null = null;

  constructor(private readonly configService: ConfigService) {}

  get sql(): PostgresClient {
    if (!this.client) {
      throw new Error(
        'PostgresService is not initialized. Ensure DATABASE_URL is configured and valid.'
      );
    }
    return this.client;
  }

  get isConfigured(): boolean {
    return Boolean(this.configService.get<string>('database.url'));
  }

  get poolInfo() {
    return this.poolMeta;
  }

  async onModuleInit(): Promise<void> {
    const connectionString = this.configService.get<string>('database.url');
    if (!connectionString) {
      this.logger.warn('DATABASE_URL is not configured; Postgres.js pool not initialized.');
      return;
    }

    const poolConfig = resolvePostgresPoolConfig(connectionString, {
      nodeEnv: this.configService.get<string>('nodeEnv'),
      poolMax: this.configService.get<number>('database.poolMax'),
      idleTimeoutSeconds: this.configService.get<number>('database.idleTimeoutSeconds'),
      connectTimeoutSeconds: this.configService.get<number>('database.connectTimeoutSeconds'),
      sslMode: this.configService.get<string>('database.ssl'),
      prepare: this.configService.get<boolean>('database.prepare')
    });

    this.client = postgres(connectionString, {
      max: poolConfig.max,
      idle_timeout: poolConfig.idleTimeout,
      connect_timeout: poolConfig.connectTimeout,
      ssl: poolConfig.ssl,
      prepare: poolConfig.prepare,
      onnotice: () => {
        // Silence noisy server NOTICE messages during normal runtime
      }
    });

    this.poolMeta = {
      max: poolConfig.max,
      idleTimeout: poolConfig.idleTimeout,
      connectTimeout: poolConfig.connectTimeout,
      sslEnabled: Boolean(poolConfig.ssl),
      prepare: poolConfig.prepare
    };

    try {
      await this.ping();
      this.logger.log(
        `Postgres.js pool connected (max=${poolConfig.max}, prepare=${poolConfig.prepare}, ssl=${poolConfig.ssl ? 'enabled' : 'disabled'})`
      );
    } catch (err) {
      // Never log the connection string or credentials
      this.logger.error(`Initial Postgres.js ping failed: ${formatSafeDatabaseError(err)}`);
    }
  }

  async ping(): Promise<boolean> {
    const rows = await this.sql<{ ok: number }[]>`SELECT 1 AS ok`;
    return rows[0]?.ok === 1;
  }

  getPoolMetadata() {
    return this.poolMeta ? { ...this.poolMeta } : null;
  }

  /**
   * Executes work inside a single atomic PostgreSQL transaction.
   * Automatically commits on resolve and rolls back on throw.
   */
  async withTransaction<T>(fn: (tx: PostgresTransaction) => Promise<T>): Promise<T> {
    return this.sql.begin(async (tx) => fn(tx)) as Promise<T>;
  }

  /**
   * Safe JSON serialization helper for JSONB columns.
   */
  json(value: unknown) {
    return this.sql.json(value as never);
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.end({ timeout: 5 });
      this.logger.log('Postgres.js pool closed gracefully.');
    } catch (err) {
      this.logger.warn(`Error closing Postgres.js pool: ${formatSafeDatabaseError(err)}`);
    } finally {
      this.client = null;
      this.poolMeta = null;
    }
  }
}
