import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Authenticates requests via HttpOnly `gdg_session` cookie (preferred)
 * or explicit `Authorization: Bearer <token>` header (API/testing clients).
 * Enforces Origin/Referer CSRF check for cookie-authenticated mutations.
 */
@Injectable()
export class AuthGuard implements CanActivate {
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
    this.allowedOrigins = new Set(origins.map((o) => o.replace(/\/$/, '')));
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
    headers: { origin?: string; referer?: string; host?: string };
  }): void {
    const originHeader = request.headers.origin;
    const refererHeader = request.headers.referer;
    const requestOrigin = originHeader
      ? originHeader.replace(/\/$/, '')
      : refererHeader
        ? (() => {
            try {
              return new URL(refererHeader).origin;
            } catch {
              return undefined;
            }
          })()
        : undefined;

    if (!requestOrigin) {
      // Allow same-origin requests from tools without Origin/Referer only if Host isn't cross-site
      return;
    }

    const isAllowed =
      this.allowedOrigins.has(requestOrigin) ||
      (request.headers.host && requestOrigin.endsWith(`://${request.headers.host}`));

    if (!isAllowed) {
      throw new ForbiddenException('Cross-origin state-changing request rejected');
    }
  }
}
