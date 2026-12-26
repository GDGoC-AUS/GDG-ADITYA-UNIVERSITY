import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    const start = Date.now();
    const { method, originalUrl } = req;

    res.on('finish', () => {
      const duration = Date.now() - start;
      const status = res.statusCode;
      if (status >= 500) {
        this.logger.error(`${method} ${originalUrl} ${status} - ${duration}ms`);
      } else if (status >= 400) {
        this.logger.warn(`${method} ${originalUrl} ${status} - ${duration}ms`);
      } else if (!originalUrl.endsWith('/health')) {
        this.logger.log(`${method} ${originalUrl} ${status} - ${duration}ms`);
      }
    });

    next();
  }
}
