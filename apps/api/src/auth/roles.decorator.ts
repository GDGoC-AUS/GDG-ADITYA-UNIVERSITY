import { SetMetadata } from '@nestjs/common';
import { UserRole } from '@gdg/types';

export const ROLES_KEY = 'roles';

/**
 * Decorator to specify required roles for a route
 * Usage: @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
