import { ApiError } from './client';

const KNOWN = new Set([
  'NAME_ALREADY_EXISTS',
  'SKILL_AREA_NOT_AVAILABLE',
  'SKILL_ALREADY_EXISTS',
  'SKILL_ALREADY_PROPOSED',
  'SKILL_NOT_PENDING',
  'SKILL_NOT_APPROVED',
  'SKILL_NOT_FOUND',
  'STUDY_PATH_NOT_FOUND',
  'SKILL_AREA_NOT_FOUND',
]);

/** Chiave di it.json per l'errore di un'operazione sul catalogo. */
export function catalogErrorKey(err: unknown): string {
  if (err instanceof ApiError && err.code && KNOWN.has(err.code)) return `catalog.errors.${err.code}`;
  if (err instanceof ApiError && err.status === 403) return 'catalog.errors.forbidden';
  return 'catalog.errors.generic';
}
