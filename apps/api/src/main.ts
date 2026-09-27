import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, { rawBody: true });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('port', 3001);
  const nodeEnv = configService.get<string>('nodeEnv', 'development');
  const corsOrigins = configService.get<string[]>('cors.origins', [
    'http://localhost:3000',
    'http://127.0.0.1:3000'
  ]);

  // Enable graceful shutdown hooks
  app.enableShutdownHooks();

  // Configure body size limits
  app.use(json({ limit: '10mb' }));
  app.use(urlencoded({ extended: true, limit: '10mb' }));

  // Security headers via Helmet
  app.use(helmet());

  // Global CORS configuration
  app.enableCors({
    origin: corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
    credentials: true
  });

  // Global API prefix
  app.setGlobalPrefix('api');

  // Global exception filter for resilience
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global request validation pipe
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

  // OpenAPI / Swagger Documentation - Gated in production unless explicitly enabled
  const enableSwagger = configService.get<string>(
    'enableSwagger',
    nodeEnv !== 'production' ? 'true' : 'false'
  );
  if (enableSwagger === 'true' || nodeEnv !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('GDG on Campus Aditya University API')
      .setDescription('Production REST API for GDG on Campus event management platform')
      .setVersion('0.1.0')
      .addTag('Health')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
    logger.log(`📚 API Documentation available at: http://localhost:${port}/api/docs`);
  }

  await app.listen(port);
  logger.log(`🚀 GDG Backend API is running on: http://localhost:${port}/api`);
}

void bootstrap();
