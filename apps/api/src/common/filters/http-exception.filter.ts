import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
  Optional
} from '@nestjs/common';
import { Request, Response } from 'express';
import {
  formatSafeDatabaseError,
  isPostgresError,
  mapPostgresError
} from '../../database/postgres.errors';
import { RuntimeMetricsService } from '../metrics/runtime-metrics.service';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(@Optional() private readonly metrics?: RuntimeMetricsService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] | object = 'Internal server error';
    const isProduction = process.env.NODE_ENV === 'production';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'object' && res !== null) {
        const resObj = res as Record<string, unknown>;
        message = (resObj.message as string | string[] | object) || exception.message;
      } else {
        message = res;
      }
    } else if (isPostgresError(exception)) {
      const mapped = mapPostgresError(exception);
      if (mapped instanceof HttpException) {
        status = mapped.getStatus();
        message = mapped.message;
      }
    } else if (!isProduction && exception instanceof Error) {
      message = exception.message;
    }

    const safePath = (request.url || '').split('?')[0];
    if (status >= 500) {
      const detail = isPostgresError(exception)
        ? formatSafeDatabaseError(exception)
        : exception instanceof Error
          ? exception.stack
          : String(exception);
      this.logger.error(`[${request.method}] ${safePath} - ${status}: ${detail}`);
      this.metrics?.recordException({
        method: request.method,
        path: safePath,
        statusCode: status,
        message: typeof message === 'string' ? message : 'Internal server error'
      });
    } else {
      this.logger.warn(
        `[${request.method}] ${safePath} - ${status}: ${JSON.stringify(message)}`
      );
    }

    response.status(status).json({
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
      path: safePath
    });
  }
}
