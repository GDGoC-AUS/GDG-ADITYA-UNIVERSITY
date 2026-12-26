import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@gdg/types';
import { ROLES_KEY } from './roles.decorator';

/**
 * Role-based access control guard.
 * SUPER_ADMIN always satisfies role checks for admin routes.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass()
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    if (user.role === UserRole.SUPER_ADMIN || requiredRoles.includes(user.role)) {
      return true;
    }

    throw new ForbiddenException(`Access denied. Required roles: ${requiredRoles.join(', ')}`);
  }
}
