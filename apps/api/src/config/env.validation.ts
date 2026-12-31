import { plainToInstance } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, validateSync } from 'class-validator';

export enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test'
}

export class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @IsNumber()
  @IsOptional()
  PORT: number = 3001;

  @IsString()
  @IsOptional()
  DATABASE_URL?: string;

  @IsString()
  @IsOptional()
  DIRECT_URL?: string;

  @IsNumber()
  @IsOptional()
  DB_POOL_MAX?: number = 10;

  @IsNumber()
  @IsOptional()
  DB_IDLE_TIMEOUT_SEC?: number = 20;

  @IsNumber()
  @IsOptional()
  DB_IDLE_TIMEOUT_SECONDS?: number;

  @IsNumber()
  @IsOptional()
  DB_CONNECT_TIMEOUT_SEC?: number = 10;

  @IsNumber()
  @IsOptional()
  DB_CONNECT_TIMEOUT_SECONDS?: number;

  @IsString()
  @IsOptional()
  DB_SSL?: string;

  @IsString()
  @IsOptional()
  DB_PREPARE?: string;

  @IsString()
  @IsOptional()
  CORS_ORIGINS: string = 'http://localhost:3000,http://127.0.0.1:3000';

  @IsString()
  @IsOptional()
  SESSION_COOKIE_NAME?: string = 'gdg_session';

  @IsNumber()
  @IsOptional()
  SESSION_TTL_HOURS?: number = 24;

  @IsString()
  @IsOptional()
  COOKIE_SECURE?: string;

  @IsString()
  @IsOptional()
  REQUIRE_ADMIN_OTP?: string;

  @IsString()
  @IsOptional()
  SUPABASE_URL?: string;

  @IsString()
  @IsOptional()
  SUPABASE_SERVICE_ROLE_KEY?: string;

  @IsString()
  @IsOptional()
  SUPABASE_PUBLIC_BUCKET?: string = 'event-media';

  @IsString()
  @IsOptional()
  SUPABASE_PRIVATE_BUCKET?: string = 'user-private';

  @IsString()
  @IsOptional()
  S3_ENDPOINT?: string;

  @IsString()
  @IsOptional()
  S3_REGION?: string = 'ap-southeast-2';

  @IsString()
  @IsOptional()
  S3_ACCESS_KEY_ID?: string;

  @IsString()
  @IsOptional()
  S3_SECRET_ACCESS_KEY?: string;

  @IsString()
  @IsOptional()
  S3_PUBLIC_BASE_URL?: string;

  @IsString()
  @IsOptional()
  IMAGEKIT_PUBLIC_KEY?: string;

  @IsString()
  @IsOptional()
  IMAGEKIT_PRIVATE_KEY?: string;

  @IsString()
  @IsOptional()
  IMAGEKIT_URL_ENDPOINT?: string;

  @IsString()
  @IsOptional()
  RESEND_API_KEY?: string;

  @IsString()
  @IsOptional()
  RESEND_WEBHOOK_SECRET?: string;

  @IsString()
  @IsOptional()
  EMAIL_FROM?: string;

  @IsString()
  @IsOptional()
  EMAIL_REPLY_TO?: string;

  @IsString()
  @IsOptional()
  SUPPORT_EMAIL?: string;

  @IsString()
  @IsOptional()
  ADMIN_EMAIL?: string;

  @IsString()
  @IsOptional()
  ADMIN_CONTACT_EMAIL?: string;

  @IsString()
  @IsOptional()
  EMAIL_WORKER_SECRET?: string;

  @IsString()
  @IsOptional()
  EMAIL_REMINDER_WINDOWS_HOURS?: string;

  @IsNumber()
  @IsOptional()
  EMAIL_MAX_ATTEMPTS?: number = 5;

  @IsNumber()
  @IsOptional()
  EMAIL_BATCH_SIZE?: number = 25;

  @IsString()
  @IsOptional()
  NEXT_PUBLIC_SITE_URL?: string;

  @IsString()
  @IsOptional()
  ENABLE_SWAGGER?: string;
}

export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true
  });
  const errors = validateSync(validatedConfig, { skipMissingProperties: false });

  if (errors.length > 0) {
    throw new Error(`Environment validation failed: ${errors.toString()}`);
  }

  if (validatedConfig.DATABASE_URL) {
    let parsed: URL;
    try {
      parsed = new URL(validatedConfig.DATABASE_URL);
    } catch {
      throw new Error(
        'Environment validation failed: DATABASE_URL must be a valid PostgreSQL URL.'
      );
    }
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      throw new Error(
        'Environment validation failed: DATABASE_URL must use postgres:// or postgresql://.'
      );
    }
    if (
      validatedConfig.NODE_ENV === Environment.Production &&
      (validatedConfig.DB_SSL || '').trim().toLowerCase() === 'disable' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1' &&
      parsed.hostname !== '::1'
    ) {
      throw new Error(
        'Environment validation failed: DB_SSL cannot be disabled for hosted PostgreSQL in production.'
      );
    }
  } else if (validatedConfig.NODE_ENV === Environment.Production) {
    throw new Error('Environment validation failed: DATABASE_URL is required in production.');
  }

  if (validatedConfig.NODE_ENV === Environment.Production) {
    if (validatedConfig.COOKIE_SECURE !== 'true') {
      throw new Error(
        'Environment validation failed: COOKIE_SECURE=true is required in production.'
      );
    }

    if (validatedConfig.ENABLE_SWAGGER === 'true') {
      throw new Error('Environment validation failed: Swagger must be disabled in production.');
    }

    const origins = validatedConfig.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
    let siteUrl: URL;
    try {
      siteUrl = new URL(validatedConfig.NEXT_PUBLIC_SITE_URL || '');
    } catch {
      throw new Error(
        'Environment validation failed: NEXT_PUBLIC_SITE_URL must be the production HTTPS origin.'
      );
    }

    if (siteUrl.protocol !== 'https:' || siteUrl.origin !== validatedConfig.NEXT_PUBLIC_SITE_URL) {
      throw new Error(
        'Environment validation failed: NEXT_PUBLIC_SITE_URL must be the exact production HTTPS origin.'
      );
    }

    if (origins.length === 0) {
      throw new Error(
        'Environment validation failed: production CORS_ORIGINS must specify at least one explicit HTTPS origin.'
      );
    }

    const normalizedOrigins: string[] = [];
    for (const rawOrigin of origins) {
      if (rawOrigin === '*') {
        throw new Error(
          'Environment validation failed: wildcard (*) CORS_ORIGINS is forbidden in production.'
        );
      }
      let parsedOrigin: URL;
      try {
        parsedOrigin = new URL(rawOrigin);
      } catch {
        throw new Error(
          `Environment validation failed: invalid production CORS origin "${rawOrigin}".`
        );
      }
      if (parsedOrigin.protocol !== 'https:' || parsedOrigin.origin !== rawOrigin) {
        throw new Error(
          'Environment validation failed: production CORS_ORIGINS must contain exact HTTPS origins only.'
        );
      }
      normalizedOrigins.push(parsedOrigin.origin);
    }

    if (!normalizedOrigins.includes(siteUrl.origin)) {
      throw new Error(
        'Environment validation failed: production CORS_ORIGINS must include the exact HTTPS NEXT_PUBLIC_SITE_URL origin.'
      );
    }
  }

  return validatedConfig;
}
