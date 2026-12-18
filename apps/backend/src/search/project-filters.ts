import type { Prisma, ProjectStatus, SkillLevel, UserRole } from '@prisma/client';
import { FINISHED_STATUSES } from '../projects/project-rules.js';
import { levelsAtLeast, searchWords } from './people-filters.js';

/** Filtri della scheda Progetti di Esplora (RF-14), già validati dal DTO. */
export interface ProjectFilters {
  q?: string;
  skillIds?: string[];
  areaId?: string;
  status?: ProjectStatus;
  onlyOpenRoles?: boolean;
}

/** Filtri della scheda Ruoli aperti (RF-14). "Adatti a me" si calcola dopo, in TypeScript. */
export interface RoleFilters {
  q?: string;
  skillIds?: string[];
  areaId?: string;
  /** Il livello che ho: compaiono i ruoli che chiedono al massimo questo livello. */
  myLevel?: SkillLevel;
}

type Viewer = { id: string; role: UserRole };

/** I livelli più alti di quello dato (AVANZATO → nessuno). */
export function levelsAbove(level: SkillLevel): SkillLevel[] {
  return levelsAtLeast(level).slice(1);
}

const contains = (word: string) => ({ contains: word, mode: 'insensitive' as const });

/** Come il feed di RF-08: niente eliminati; i nascosti dalla moderazione solo per l'admin e il proprietario. */
function visibleProject(viewer: Viewer): Prisma.ProjectWhereInput {
  return { deletedAt: null, ...(viewer.role === 'ADMIN' ? {} : { OR: [{ hiddenAt: null }, { ownerId: viewer.id }] }) };
}

/**
 * Filtro Prisma della scheda Progetti (RF-14).
 * - Senza stato scelto: solo progetti non conclusi né abbandonati (Idea e In corso).
 * - Competenze: per ognuna, un ruolo del progetto la richiede. Area: almeno una competenza richiesta è dell'area.
 * - Testo: ogni parola nel titolo, nella descrizione o in una competenza richiesta.
 */
export function projectsWhere(filters: ProjectFilters, viewer: Viewer): Prisma.ProjectWhereInput {
  const and: Prisma.ProjectWhereInput[] = [
    ...(filters.skillIds ?? []).map((skillId) => ({ roles: { some: { skills: { some: { skillId } } } } })),
    ...(filters.areaId ? [{ roles: { some: { skills: { some: { skill: { areaId: filters.areaId } } } } } }] : []),
    ...(filters.onlyOpenRoles ? [{ status: { notIn: FINISHED_STATUSES }, roles: { some: { status: 'APERTO' as const } } }] : []),
    ...searchWords(filters.q).map((word) => ({
      OR: [
        { title: contains(word) },
        { description: contains(word) },
        { roles: { some: { skills: { some: { skill: { name: contains(word) } } } } } },
      ],
    })),
  ];
  return {
    ...visibleProject(viewer),
    status: filters.status ?? { notIn: FINISHED_STATUSES },
    ...(and.length > 0 ? { AND: and } : {}),
  };
}

/**
 * Filtro Prisma della scheda Ruoli aperti (RF-14): solo ruoli APERTI di progetti visibili e non conclusi.
 * - Il mio livello: nessuna competenza del ruolo (tra quelle scelte, se ce ne sono) chiede un livello più alto.
 * - Testo: ogni parola nel titolo o nella descrizione del ruolo, nel titolo del progetto o in una competenza richiesta.
 */
export function rolesWhere(filters: RoleFilters, viewer: Viewer): Prisma.ProjectRoleWhereInput {
  const skillIds = filters.skillIds ?? [];
  const tooHigh = filters.myLevel ? levelsAbove(filters.myLevel) : [];

  const and: Prisma.ProjectRoleWhereInput[] = [
    ...skillIds.map((skillId) => ({ skills: { some: { skillId } } })),
    ...(filters.areaId ? [{ skills: { some: { skill: { areaId: filters.areaId } } } }] : []),
    ...(tooHigh.length > 0
      ? [{ skills: { none: { minLevel: { in: tooHigh }, ...(skillIds.length > 0 ? { skillId: { in: skillIds } } : {}) } } }]
      : []),
    ...searchWords(filters.q).map((word) => ({
      OR: [
        { title: contains(word) },
        { description: contains(word) },
        { project: { title: contains(word) } },
        { skills: { some: { skill: { name: contains(word) } } } },
      ],
    })),
  ];
  return {
    status: 'APERTO',
    project: { ...visibleProject(viewer), status: { notIn: FINISHED_STATUSES } },
    ...(and.length > 0 ? { AND: and } : {}),
  };
}
