import { HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@prisma/client';
import { apiError } from '../common/api-error.js';
import type { AuthUser } from './decorators/current-user.decorator.js';
import { ROLES_KEY } from './decorators/roles.decorator.js';

/**
 * Guard globale che lavora dopo `JwtAuthGuard`: se la rotta ha `@Roles(...)`,
 * lascia passare solo chi ha uno di quei ruoli. Senza `@Roles` non blocca nulla.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // @Roles() può stare sul metodo o su tutto il controller; quello sul metodo vince.
    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;

    const user = context.switchToHttp().getRequest<{ user?: AuthUser }>().user;
    if (!user || !roles.includes(user.role)) {
      throw apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Non hai i permessi per questa azione');
    }
    return true;
  }
}
