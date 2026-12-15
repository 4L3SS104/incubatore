import type { Availability, Prisma, SkillLevel, UserRole } from '@prisma/client';
import { availableNowWhere } from '../profile/availability.js';

/** Livelli in ordine crescente: BASE=1 < INTERMEDIO=2 < AVANZATO=3. */
const LEVELS: SkillLevel[] = ['BASE', 'INTERMEDIO', 'AVANZATO'];

/** Filtri della ricerca persone (RF-13), già validati dal DTO. */
export interface PeopleFilters {
  q?: string;
  skillIds?: string[];
  minLevel?: SkillLevel;
  availability?: Availability;
  studyPathId?: string;
  onlyTeachers?: boolean;
}

/**
 * Il livello dato e quelli sopra. Prisma non sa fare `gte` su un enum,
 * quindi "almeno INTERMEDIO" diventa `level: { in: ['INTERMEDIO', 'AVANZATO'] }`.
 */
export function levelsAtLeast(min: SkillLevel): SkillLevel[] {
  return LEVELS.slice(LEVELS.indexOf(min));
}

/** Parole del testo cercato, al massimo 5 (una ricerca lunghissima non diventa una query enorme). */
export function searchWords(q: string | undefined): string[] {
  return (q ?? '').split(/\s+/).filter(Boolean).slice(0, 5);
}

/**
 * Filtro Prisma della ricerca persone (RF-13).
 * - Sempre esclusi: admin e account non ATTIVI; i profili nascosti dalla moderazione li vede solo l'admin.
 * - Più competenze: la persona le deve avere tutte, ognuna almeno al livello minimo.
 * - Testo: ogni parola nel nome, nel cognome o nel nome di una competenza (mai nell'email).
 */
export function peopleWhere(
  filters: PeopleFilters,
  viewer: { role: UserRole },
  now: Date = new Date(),
): Prisma.UserWhereInput {
  const levels = levelsAtLeast(filters.minLevel ?? 'BASE');
  const words = searchWords(filters.q);

  const and: Prisma.UserWhereInput[] = [
    ...(filters.skillIds ?? []).map((skillId) => ({ skills: { some: { skillId, level: { in: levels } } } })),
    ...(filters.availability ? [availableNowWhere(filters.availability, now)] : []),
    ...words.map((word) => {
      const contains = { contains: word, mode: 'insensitive' as const };
      return {
        OR: [{ firstName: contains }, { lastName: contains }, { skills: { some: { skill: { name: contains } } } }],
      };
    }),
  ];

  return {
    status: 'ATTIVO',
    role: filters.onlyTeachers ? 'DOCENTE' : { in: ['STUDENTE', 'DOCENTE'] },
    ...(viewer.role === 'ADMIN' ? {} : { profileHiddenAt: null }),
    ...(filters.studyPathId ? { studyPathId: filters.studyPathId } : {}),
    ...(and.length > 0 ? { AND: and } : {}),
  };
}
