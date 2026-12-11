import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { User } from '@prisma/client';

/** Utente loggato, come lo mette nella richiesta `JwtAuthGuard`: solo i dati che servono ai permessi. */
export type AuthUser = Pick<User, 'id' | 'email' | 'role'>;

/** Nel controller: `metodo(@CurrentUser() user: AuthUser)`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
