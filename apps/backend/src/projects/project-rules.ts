import { HttpStatus } from '@nestjs/common';
import type { ProjectStatus, SkillLevel } from '@prisma/client';
import { apiError } from '../common/api-error.js';

/**
 * Regole pure di RF-08 e RF-09 (niente database): si testano da sole.
 */

/** Stati finali: il progetto è in sola lettura e i ruoli sono chiusi. */
export const FINISHED_STATUSES: ProjectStatus[] = ['CONCLUSO', 'ABBANDONATO'];
export const isFinished = (status: ProjectStatus): boolean => FINISHED_STATUSES.includes(status);

/** Cambi di stato permessi: IDEA ↔ IN_CORSO → CONCLUSO o ABBANDONATO, che sono definitivi. */
const TRANSITIONS: Record<ProjectStatus, readonly ProjectStatus[]> = {
  IDEA: ['IN_CORSO', 'CONCLUSO', 'ABBANDONATO'],
  IN_CORSO: ['IDEA', 'CONCLUSO', 'ABBANDONATO'],
  CONCLUSO: [],
  ABBANDONATO: [],
};

export function canTransition(from: ProjectStatus, to: ProjectStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

const LEVEL_RANK: Record<SkillLevel, number> = { BASE: 1, INTERMEDIO: 2, AVANZATO: 3 };

/**
 * Badge "adatto a te": ho tutte le competenze del ruolo almeno al livello minimo.
 * Un ruolo senza competenze richieste non è "adatto" a nessuno in particolare.
 */
export function matchesRole(
  required: { skillId: string; minLevel: SkillLevel | null }[],
  mine: ReadonlyMap<string, SkillLevel>,
): boolean {
  if (required.length === 0) return false;
  return required.every(({ skillId, minLevel }) => {
    const level = mine.get(skillId);
    return level !== undefined && LEVEL_RANK[level] >= LEVEL_RANK[minLevel ?? 'BASE'];
  });
}

/** Cursore del feed: data e id dell'ultimo progetto, in base64url (due progetti possono avere la stessa data). */
export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString('base64url');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  const [iso, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const createdAt = new Date(iso ?? '');
  if (!id || !UUID.test(id) || Number.isNaN(createdAt.getTime())) {
    throw apiError(HttpStatus.BAD_REQUEST, 'INVALID_CURSOR', 'Cursore non valido');
  }
  return { createdAt, id };
}

/** URL dell'immagine di copertina; `v` cambia a ogni nuova immagine, così il browser non usa la vecchia in cache. */
export function projectImageUrl(projectId: string, imagePath: string | null): string | null {
  if (!imagePath) return null;
  const version = imagePath.split('/').pop()?.split('.')[0] ?? '';
  return `/api/projects/${projectId}/image?v=${version}`;
}

// ─── Errori comuni ───

export const projectNotFound = () => apiError(HttpStatus.NOT_FOUND, 'PROJECT_NOT_FOUND', 'Progetto non trovato');
export const notOwner = () =>
  apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Solo il proprietario può fare questa azione');
export const projectConcluded = () =>
  apiError(HttpStatus.CONFLICT, 'PROJECT_CONCLUDED', 'Il progetto è concluso o abbandonato: è in sola lettura');
export const roleNotFound = () => apiError(HttpStatus.NOT_FOUND, 'ROLE_NOT_FOUND', 'Ruolo non trovato');
