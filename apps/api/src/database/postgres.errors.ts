import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  ServiceUnavailableException
} from '@nestjs/common';

export interface PostgresErrorLike {
  code?: string;
  constraint_name?: string;
  column_name?: string;
  table_name?: string;
  detail?: string;
  message?: string;
}

const CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EPIPE',
  'CONNECT_TIMEOUT',
  'CONNECTION_CLOSED',
  'CONNECTION_ENDED',
  'CONNECTION_DESTROYED',
  '53300', // too_many_connections
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08004', // sqlserver_rejected_establishment_of_sqlconnection
  '08006', // connection_failure
  '28P01', // invalid_password (do not leak auth detail)
  '28000'  // invalid_authorization_specification
]);

export function isPostgresError(error: unknown): error is PostgresErrorLike {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  );
}

/**
 * Returns a redacted error summary safe for structured logs.
 * Never includes SQL text, parameter values, or connection strings.
 */
export function formatSafeDatabaseError(error: unknown): string {
  if (isPostgresError(error)) {
    const code = error.code ?? 'UNKNOWN';
    if (code === '28P01' || code === '28000') {
      return `PostgreSQL authentication error (code=${code})`;
    }
    const constraint = error.constraint_name ? `, constraint=${error.constraint_name}` : '';
    return `PostgreSQL error (code=${code}${constraint})`;
  }
  if (error instanceof Error) {
    return error.message.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[REDACTED]');
  }
  return 'Unknown database error';
}

/**
 * Translates PostgreSQL SQLSTATE & Postgres.js connection error codes into
 * safe HTTP exceptions without leaking raw SQL, credentials, or schema details.
 */
export function mapPostgresError(
  error: unknown,
  context: {
    uniqueMessage?: string;
    foreignKeyMessage?: string;
    invalidInputMessage?: string;
    checkMessage?: string;
    unavailableMessage?: string;
  } = {}
): Error {
  if (!isPostgresError(error)) {
    return error instanceof Error
      ? error
      : new InternalServerErrorException('Database operation failed');
  }

  const code = error.code ?? '';

  if (CONNECTION_ERROR_CODES.has(code)) {
    return new ServiceUnavailableException(
      context.unavailableMessage ?? 'Database is temporarily unavailable'
    );
  }

  switch (code) {
    case '23505':
      return new ConflictException(
        context.uniqueMessage ?? 'A record with this value already exists'
      );
    case '23503':
      return new BadRequestException(
        context.foreignKeyMessage ?? 'Referenced record does not exist'
      );
    case '22P02':
      return new BadRequestException(
        context.invalidInputMessage ?? 'Invalid identifier or value'
      );
    case '23514':
      return new BadRequestException(
        context.checkMessage ?? 'Database constraint validation failed'
      );
    case '23502':
      return new BadRequestException(
        context.invalidInputMessage ?? 'Required database field is missing'
      );
    case '40001':
    case '40P01':
      return new ConflictException('Concurrent update conflict; please retry');
    default:
      return new InternalServerErrorException('Database operation failed');
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return isPostgresError(error) && error.code === '23505';
}

export function isForeignKeyViolation(error: unknown): boolean {
  return isPostgresError(error) && error.code === '23503';
}
