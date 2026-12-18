import type { Prisma, SkillLevel, UserRole } from '@prisma/client';
import { isFinished, projectImageUrl } from '../projects/project-rules.js';
import { roleSelect, toRole } from '../projects/project-view.service.js';

// ─── Scheda Progetti ───

/** Campi di un progetto per la miniatura della griglia. */
export const projectThumbSelect = {
  id: true,
  title: true,
  imagePath: true,
  status: true,
  hiddenAt: true,
  roles: { select: { status: true, seats: true, _count: { select: { members: { where: { leftAt: null } } } } } },
} satisfies Prisma.ProjectSelect;

export type ProjectThumbRow = Prisma.ProjectGetPayload<{ select: typeof projectThumbSelect }>;

/** Miniatura della scheda Progetti (RF-14): ruoli aperti = APERTI con posti liberi, zero se il progetto è concluso. */
export function toProjectThumb(row: ProjectThumbRow) {
  const openRoles =
    isFinished(row.status) ? 0 : row.roles.filter((r) => r.status === 'APERTO' && r._count.members < r.seats).length;
  return {
    id: row.id,
    title: row.title,
    imageUrl: projectImageUrl(row.id, row.imagePath),
    status: row.status,
    hidden: row.hiddenAt !== null,
    openRoles,
  };
}

export type ProjectThumb = ReturnType<typeof toProjectThumb>;

// ─── Scheda Ruoli aperti ───

/** Campi di un ruolo (gli stessi del dettaglio progetto, RF-09) più il suo progetto. */
export const roleResultSelect = {
  ...roleSelect,
  project: { select: { id: true, title: true, imagePath: true, ownerId: true } },
} satisfies Prisma.ProjectRoleSelect;

export type RoleResultRow = Prisma.ProjectRoleGetPayload<{ select: typeof roleResultSelect }>;

/** Chi guarda: le sue competenze, i progetti di cui è membro attivo, i ruoli dove ha una candidatura in attesa. */
export interface RoleViewerContext {
  viewer: { id: string; role: UserRole };
  mySkills: ReadonlyMap<string, SkillLevel>;
  myProjectIds: ReadonlySet<string>;
  myPendingRoleIds: ReadonlySet<string>;
}

const NO_SKILLS: ReadonlyMap<string, SkillLevel> = new Map();

/**
 * Risultato della scheda Ruoli (RF-14): il ruolo come nel dettaglio progetto (posti, competenze, "adatto a te")
 * più il progetto e se ci si può candidare. Stesse regole del backend di RF-10: non l'admin, non il proprietario
 * o un membro, non con una candidatura già in attesa, solo con posti liberi.
 */
export function toRoleResult(row: RoleResultRow, ctx: RoleViewerContext) {
  const inside = row.project.ownerId === ctx.viewer.id || ctx.myProjectIds.has(row.project.id);
  const outsider = ctx.viewer.role !== 'ADMIN' && !inside;
  const base = toRole(row, outsider ? ctx.mySkills : NO_SKILLS);
  const applied = outsider && ctx.myPendingRoleIds.has(row.id);
  return {
    ...base,
    project: { id: row.project.id, title: row.project.title, imageUrl: projectImageUrl(row.project.id, row.project.imagePath) },
    canApply: outsider && !applied && base.seatsFree > 0,
    applied,
  };
}

export type RoleResult = ReturnType<typeof toRoleResult>;
