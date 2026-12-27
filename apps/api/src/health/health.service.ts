import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthResponse, VersionResponse } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { formatSafeDatabaseError } from '../database/postgres.errors';

@Injectable()
export class HealthService {
  private readonly startTime = Date.now();
  private readonly version = '0.1.0';
  private readonly serviceName = 'gdg-aditya-api';
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly db: PostgresService
  ) {}

  async getHealth(): Promise<HealthResponse & { database?: string }> {
    const uptimeSeconds = Math.floor((Date.now() - this.startTime) / 1000);
    const environment = this.configService.get<string>('nodeEnv', 'development');

    let dbStatus = 'up';
    try {
      const ok = await this.db.ping();
      if (!ok) dbStatus = 'down';
    } catch (error) {
      this.logger.error(`Health check database ping failed: ${formatSafeDatabaseError(error)}`);
      dbStatus = 'down';
    }

    const status = dbStatus === 'up' ? 'ok' : 'degraded';

    return {
      status,
      service: this.serviceName,
      version: this.version,
      environment,
      uptimeSeconds,
      timestamp: new Date().toISOString(),
      database: dbStatus
    };
  }

  getVersion(): VersionResponse {
    const environment = this.configService.get<string>('nodeEnv', 'development');

    return {
      service: this.serviceName,
      version: this.version,
      nodeVersion: process.version,
      environment,
      timestamp: new Date().toISOString()
    };
  }
}
