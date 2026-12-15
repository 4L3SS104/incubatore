import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@prisma/client';

export const ROLES_KEY = 'roles';

/**
 * Limita una rotta (o tutto un controller) ai ruoli indicati, es. `@Roles('ADMIN')`.
 * Senza `@Roles` basta essere loggati. Docente = stessi permessi dello Studente.
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
