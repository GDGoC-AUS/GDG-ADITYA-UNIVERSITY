import { Injectable, Logger, NestMiddleware, Optional } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { RuntimeMetricsService } from '../metrics/runtime-metrics.service';

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  constructor(@Optional() private readonly metrics?: RuntimeMetricsService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const start = Date.now();
    const { method, originalUrl } = req;

    res.on('finish', () => {
      const duration = Date.now() - start;
      const status = res.statusCode;
      if (!originalUrl.endsWith('/health') && !originalUrl.endsWith('/health/ready')) {
        this.metrics?.recordRequest(status, duration);
      }
      if (status >= 500) {
        this.logger.error(`${method} ${originalUrl} ${status} - ${duration}ms`);
      } else if (status >= 400) {
        this.logger.warn(`${method} ${originalUrl} ${status} - ${duration}ms`);
      } else if (!originalUrl.endsWith('/health') && !originalUrl.endsWith('/health/ready')) {
        this.logger.log(`${method} ${originalUrl} ${status} - ${duration}ms`);
      }
    });

    next();
  }
}
