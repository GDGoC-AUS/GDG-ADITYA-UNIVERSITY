import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import * as cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { buildAllowedOriginSet, normalizeOrigin } from './auth/origin.util';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { RuntimeMetricsService } from './common/metrics/runtime-metrics.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, { rawBody: true });

  const configService = app.get(ConfigService);
  const metricsService = app.get(RuntimeMetricsService);
  const port = configService.get<number>('port', 3001);
  const siteUrl = configService.get<string>('siteUrl');
  const corsOrigins = configService.get<string[]>('cors.origins', [
    'http://localhost:3000',
    'http://127.0.0.1:3000'
  ]);
  const allowedOriginSet = buildAllowedOriginSet(corsOrigins, siteUrl);

  // Respect Render / reverse-proxy X-Forwarded-* headers for client IP & TLS protocol
  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter?.getInstance?.();
  if (instance && typeof instance.set === 'function') {
    instance.set('trust proxy', 1);
  }

  app.enableShutdownHooks();

  app.use(cookieParser());
  app.use(json({ limit: '5mb' }));
  app.use(urlencoded({ extended: true, limit: '5mb' }));
  app.use(helmet());

  app.enableCors({
    origin: (
      requestOrigin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void
    ) => {
      if (!requestOrigin) {
        callback(null, true);
        return;
      }
      const normalized = normalizeOrigin(requestOrigin);
      if (normalized && allowedOriginSet.has(normalized)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With', 'Origin'],
    credentials: true
  });

  // Versioned REST API prefix
  app.setGlobalPrefix('api/v1');

  app.useGlobalFilters(new HttpExceptionFilter(metricsService));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true
      }
    })
  );

  const enableSwagger = configService.get<boolean>('enableSwagger', false);
  if (enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('GDG on Campus Aditya University API')
      .setDescription('Versioned REST API for GDG on Campus Aditya University platform')
      .setVersion('1.0.0')
      .addCookieAuth('gdg_session')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/v1/docs', app, document);
    logger.log(`API Documentation available at: http://localhost:${port}/api/v1/docs`);
  }

  const server = await app.listen(port);
  server.setTimeout(30_000);
  server.keepAliveTimeout = 65_000;
  logger.log(`GDG Backend API running on: http://localhost:${port}/api/v1`);
}

void bootstrap();
