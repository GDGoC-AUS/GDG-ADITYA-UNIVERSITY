import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { buildAllowedOriginSet, evaluateSameOriginCsrf } from './origin.util';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Authenticates requests via HttpOnly `gdg_session` cookie (preferred)
 * or explicit `Authorization: Bearer <token>` header (API/testing clients).
 * Enforces normalized Origin/Referer CSRF check for cookie-authenticated mutations.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);
  private readonly cookieName: string;
  private readonly allowedOrigins: Set<string>;

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService
  ) {
    this.cookieName = this.configService.get<string>('auth.cookieName', 'gdg_session');
    const origins = this.configService.get<string[]>('cors.origins', [
      'http://localhost:3000',
      'http://127.0.0.1:3000'
    ]);
    const siteUrl = this.configService.get<string>('siteUrl');
    this.allowedOrigins = buildAllowedOriginSet(origins, siteUrl);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const { token, fromCookie } = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    if (fromCookie && MUTATING_METHODS.has(request.method)) {
      this.enforceSameOriginCsrf(request);
    }

    const user = await this.authService.validateSession(token);
    if (!user) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    request.user = user;
    request.sessionToken = token;
    return true;
  }

  private extractToken(request: {
    headers: { authorization?: string };
    cookies?: Record<string, string>;
  }): { token?: string; fromCookie: boolean } {
    const cookieToken = request.cookies?.[this.cookieName];
    if (cookieToken) {
      return { token: cookieToken, fromCookie: true };
    }

    const authorization = request.headers.authorization;
    if (authorization) {
      const [type, token] = authorization.split(' ');
      if (type === 'Bearer' && token) {
        return { token, fromCookie: false };
      }
    }

    return { token: undefined, fromCookie: false };
  }

  private enforceSameOriginCsrf(request: {
    method?: string;
    originalUrl?: string;
    protocol?: string;
    headers: {
      origin?: string;
      referer?: string;
      host?: string;
      'x-forwarded-proto'?: string;
      'sec-fetch-site'?: string;
    };
  }): void {
    const check = evaluateSameOriginCsrf(request.headers, this.allowedOrigins, request.protocol);
    if (!check.allowed) {
      this.logger.warn(
        `Rejected cookie mutation (${request.method ?? 'UNKNOWN'} ${
          (request.originalUrl || '').split('?')[0]
        }): reason=${check.reason ?? 'unknown'}, origin=${check.resolvedOrigin ?? 'none'}`
      );
      throw new ForbiddenException('Cross-origin state-changing request rejected');
    }
  }
}
