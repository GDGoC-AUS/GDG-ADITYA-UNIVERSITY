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
  NEXT_PUBLIC_SUPABASE_URL?: string;

  @IsString()
  @IsOptional()
  SUPABASE_SERVICE_ROLE_KEY?: string;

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
  EMAIL_FROM?: string;

  @IsString()
  @IsOptional()
  ADMIN_CONTACT_EMAIL?: string;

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
  return validatedConfig;
}
