import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

/**
 * Guard that validates session tokens and attaches user to request
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException('No session token provided');
    }

    try {
      const user = await this.authService.validateSession(token);

      if (!user) {
        throw new UnauthorizedException('Invalid or expired session');
      }

      // Attach user and token to request for later use
      request.user = user;
      request.sessionToken = token;

      return true;
    } catch {
      throw new UnauthorizedException('Authentication failed');
    }
  }

  private extractTokenFromHeader(request: {
    headers: { authorization?: string };
  }): string | undefined {
    const authorization = request.headers.authorization;

    if (!authorization) {
      return undefined;
    }

    const [type, token] = authorization.split(' ');

    return type === 'Bearer' ? token : undefined;
  }
}
