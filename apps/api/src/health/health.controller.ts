import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  ServiceUnavailableException
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthService } from './health.service';
import { HealthResponse, VersionResponse } from '@gdg/types';

@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('health')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Health check endpoint' })
  @ApiOkResponse({
    description: 'System health metrics and operational status',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok' },
        service: { type: 'string', example: 'gdg-aditya-api' },
        version: { type: 'string', example: '0.1.0' },
        environment: { type: 'string', example: 'development' },
        uptimeSeconds: { type: 'number', example: 120 },
        timestamp: { type: 'string', example: '2026-09-15T06:00:00.000Z' },
        database: { type: 'string', example: 'up' }
      }
    }
  })
  async getHealth(): Promise<HealthResponse & { database?: string }> {
    return this.healthService.getHealth();
  }

  @Get('health/ready')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Readiness check endpoint (returns 503 when database is unavailable)' })
  async getReadiness(): Promise<HealthResponse & { database?: string }> {
    const health = await this.healthService.getHealth();
    if (health.database !== 'up') {
      throw new ServiceUnavailableException({
        status: 'not_ready',
        database: 'down',
        timestamp: health.timestamp
      });
    }
    return health;
  }

  @Get('version')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'API Version information' })
  @ApiOkResponse({
    description: 'API version metadata and runtime information',
    schema: {
      type: 'object',
      properties: {
        service: { type: 'string', example: 'gdg-aditya-api' },
        version: { type: 'string', example: '0.1.0' },
        nodeVersion: { type: 'string', example: 'v22.13.0' },
        environment: { type: 'string', example: 'development' },
        timestamp: { type: 'string', example: '2026-09-15T06:00:00.000Z' }
      }
    }
  })
  getVersion(): VersionResponse {
    return this.healthService.getVersion();
  }
}
