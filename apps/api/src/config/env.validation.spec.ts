import 'reflect-metadata';
import { Environment, validate } from './env.validation';

const productionConfig = {
  NODE_ENV: Environment.Production,
  DATABASE_URL: 'postgresql://app:test@db.example.com:5432/postgres',
  COOKIE_SECURE: 'true',
  CORS_ORIGINS: 'https://gdg.example',
  NEXT_PUBLIC_SITE_URL: 'https://gdg.example',
  ENABLE_SWAGGER: 'false'
};

describe('production environment validation', () => {
  it('accepts a secure cookie and the exact HTTPS site origin', () => {
    expect(() => validate(productionConfig)).not.toThrow();
  });

  it('accepts multiple explicit trusted HTTPS origins including NEXT_PUBLIC_SITE_URL', () => {
    expect(() =>
      validate({
        ...productionConfig,
        CORS_ORIGINS: 'https://gdg.example,https://gdg.devs.dev'
      })
    ).not.toThrow();
  });

  it('rejects insecure cookies', () => {
    expect(() => validate({ ...productionConfig, COOKIE_SECURE: 'false' })).toThrow(
      'COOKIE_SECURE=true is required in production'
    );
  });

  it('rejects CORS_ORIGINS that omits NEXT_PUBLIC_SITE_URL', () => {
    expect(() =>
      validate({ ...productionConfig, CORS_ORIGINS: 'https://another.example' })
    ).toThrow('production CORS_ORIGINS must include the exact HTTPS');
  });

  it('rejects wildcard (*) CORS_ORIGINS in production', () => {
    expect(() => validate({ ...productionConfig, CORS_ORIGINS: '*' })).toThrow(
      'wildcard (*) CORS_ORIGINS is forbidden in production'
    );
  });

  it('rejects HTTP origins in production CORS_ORIGINS', () => {
    expect(() =>
      validate({
        ...productionConfig,
        CORS_ORIGINS: 'https://gdg.example,http://insecure.example'
      })
    ).toThrow('production CORS_ORIGINS must contain exact HTTPS origins only');
  });

  it('rejects Swagger in production', () => {
    expect(() => validate({ ...productionConfig, ENABLE_SWAGGER: 'true' })).toThrow(
      'Swagger must be disabled in production'
    );
  });
});
