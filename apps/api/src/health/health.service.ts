import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthResponse, VersionResponse } from '@gdg/types';

@Injectable()
export class HealthService {
  private readonly startTime = Date.now();
  private readonly version = '0.1.0';
  private readonly serviceName = 'gdg-aditya-api';

  constructor(private readonly configService: ConfigService) {}

  getHealth(): HealthResponse {
    const uptimeSeconds = Math.floor((Date.now() - this.startTime) / 1000);
    const environment = this.configService.get<string>('nodeEnv', 'development');

    return {
      status: 'ok',
      service: this.serviceName,
      version: this.version,
      environment,
      uptimeSeconds,
      timestamp: new Date().toISOString()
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
