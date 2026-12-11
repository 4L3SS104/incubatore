import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Apre una rotta a chi non ha fatto login (es. login, registrazione, health).
 * Tutte le altre rotte sono protette da `JwtAuthGuard`.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
