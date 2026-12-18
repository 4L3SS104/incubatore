import { Injectable } from '@nestjs/common';
import { Prisma, type ProjectStatus, type SkillLevel } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toUserChip, userChipSelect } from '../profile/user-chip.js';
import type {
  FeedPageDto,
  ProjectCardDto,
  ProjectDetailDto,
  ProjectLogEntryDto,
  ProjectPermissionsDto,
  ProjectRoleDto,
} from './dto/project-output.dto.js';
import { ProjectAccess } from './project-access.js';
import { decodeCursor, encodeCursor, isFinished, matchesRole, projectImageUrl } from './project-rules.js';

type Viewer = Pick<AuthUser, 'id' | 'role'>;
type Db = Prisma.TransactionClient;

/** Campi di un ruolo per `toRole` (usati anche dalla ricerca ruoli di RF-14). */
export const roleSelect = {
  id: true,
  title: true,
  description: true,
  seats: true,
  status: true,
  skills: { select: { skillId: true, minLevel: true, skill: { select: { name: true } } }, orderBy: { skill: { name: 'asc' } } },
  _count: { select: { members: { where: { leftAt: null } } } },
} satisfies Prisma.ProjectRoleSelect;

const cardSelect = {
  id: true,
  ownerId: true,
  title: true,
  description: true,
  imagePath: true,
  status: true,
  hiddenAt: true,
  createdAt: true,
  owner: { select: userChipSelect },
  roles: { select: roleSelect, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.ProjectSelect;

const detailSelect = {
  ...cardSelect,
  updatedAt: true,
  concludedAt: true,
  deletedAt: true,
  deletionReason: true,
  members: {
    where: { leftAt: null },
    select: { userId: true, roleId: true, joinedAt: true, user: { select: userChipSelect }, role: { select: { title: true } } },
    orderBy: { joinedAt: 'asc' },
  },
} satisfies Prisma.ProjectSelect;

export type RoleRow = Prisma.ProjectRoleGetPayload<{ select: typeof roleSelect }>;

/**
 * Letture di RF-08/09: feed, dettaglio, storico.
 * Calcola qui posti occupati, "adatto a te" e permessi di chi guarda, così il frontend non indovina.
 */
@Injectable()
export class ProjectViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccess,
  ) {}

  /** Home: dai più recenti, a pagine con cursore (data + id). Eliminati mai; nascosti solo ad admin e proprietario. */
  async feed(viewer: Viewer, cursor: string | undefined, limit = 10): Promise<FeedPageDto> {
    const after = cursor ? decodeCursor(cursor) : null;
    const where: Prisma.ProjectWhereInput = {
      deletedAt: null,
      ...(viewer.role === 'ADMIN' ? {} : { OR: [{ hiddenAt: null }, { ownerId: viewer.id }] }),
      ...(after
        ? {
            AND: [
              {
                OR: [
                  { createdAt: { lt: after.createdAt } },
                  { createdAt: after.createdAt, id: { lt: after.id } },
                ],
              },
            ],
          }
        : {}),
    };
    const rows = await this.prisma.project.findMany({
      where,
      select: cardSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    const mine = await this.mySkills(this.prisma, viewer);

    const items: ProjectCardDto[] = page.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      imageUrl: projectImageUrl(p.id, p.imagePath),
      status: p.status,
      createdAt: p.createdAt.toISOString(),
      owner: toUserChip(p.owner),
      hidden: p.hiddenAt !== null,
      openRoles:
        isFinished(p.status)
          ? []
          : p.roles
              .map((r) => toRole(r, p.ownerId === viewer.id ? EMPTY : mine))
              .filter((r) => r.status === 'APERTO' && r.seatsFree > 0),
    }));
    const last = page.at(-1);
    return { items, nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null };
  }

  /** Dettaglio (U3) con ruoli, membri attivi e permessi. 404 se chi guarda non può vederlo. */
  async detail(projectId: string, viewer: Viewer, db: Db = this.prisma): Promise<ProjectDetailDto> {
    await this.access.visible(db, projectId, viewer);
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, select: detailSelect });

    const isAdmin = viewer.role === 'ADMIN';
    const isOwner = p.ownerId === viewer.id;
    const isMember = p.members.some((m) => m.userId === viewer.id);
    const mine = isMember || isAdmin ? EMPTY : await this.mySkills(db, viewer);
    const now = new Date();
    const pending = { status: 'IN_ATTESA' as const, expiresAt: { gt: now }, role: { projectId } };
    const [myApplications, pendingApplications] = await Promise.all([
      isAdmin || isMember
        ? []
        : db.application.findMany({ where: { ...pending, applicantId: viewer.id }, select: { id: true, roleId: true } }),
      isOwner ? db.application.count({ where: pending }) : 0,
    ]);

    return {
      id: p.id,
      title: p.title,
      description: p.description,
      imageUrl: projectImageUrl(p.id, p.imagePath),
      status: p.status,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      concludedAt: p.concludedAt?.toISOString() ?? null,
      hidden: p.hiddenAt !== null,
      deletedAt: p.deletedAt?.toISOString() ?? null,
      deletionReason: isAdmin ? p.deletionReason : null,
      owner: toUserChip(p.owner),
      roles: p.roles.map((r) => toRole(r, mine)),
      members: p.members.map((m) => ({
        user: toUserChip(m.user),
        roleId: m.roleId,
        roleTitle: m.role?.title ?? null,
        isOwner: m.userId === p.ownerId,
        joinedAt: m.joinedAt.toISOString(),
      })),
      permissions: permissions({ isAdmin, isOwner, isMember, status: p.status, deleted: p.deletedAt !== null }),
      myApplications,
      pendingApplications,
    };
  }

  /** Storico (scheda Storico): dal più recente. */
  async log(projectId: string, viewer: Viewer): Promise<ProjectLogEntryDto[]> {
    await this.access.team(this.prisma, projectId, viewer);
    const rows = await this.prisma.projectLog.findMany({
      where: { projectId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 500,
      select: {
        id: true,
        action: true,
        reason: true,
        fromStatus: true,
        toStatus: true,
        oldSeats: true,
        newSeats: true,
        createdAt: true,
        actor: { select: userChipSelect },
        targetUser: { select: userChipSelect },
        role: { select: { title: true } },
      },
    });
    return rows.map(({ role, createdAt, actor, targetUser, ...row }) => ({
      ...row,
      actor: toUserChip(actor),
      targetUser: targetUser ? toUserChip(targetUser) : null,
      roleTitle: role?.title ?? null,
      createdAt: createdAt.toISOString(),
    }));
  }

  private async mySkills(db: Db, viewer: Viewer): Promise<ReadonlyMap<string, SkillLevel>> {
    if (viewer.role === 'ADMIN') return EMPTY;
    const skills = await db.userSkill.findMany({ where: { userId: viewer.id }, select: { skillId: true, level: true } });
    return new Map(skills.map((s) => [s.skillId, s.level]));
  }
}

const EMPTY: ReadonlyMap<string, SkillLevel> = new Map();

export function toRole(r: RoleRow, mine: ReadonlyMap<string, SkillLevel>): ProjectRoleDto {
  const seatsTaken = r._count.members;
  const skills = r.skills.map((s) => ({ skillId: s.skillId, name: s.skill.name, minLevel: s.minLevel }));
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    seats: r.seats,
    seatsTaken,
    seatsFree: Math.max(r.seats - seatsTaken, 0),
    status: r.status,
    skills,
    matchesMe: matchesRole(skills, mine),
  };
}

export function permissions(v: {
  isAdmin: boolean;
  isOwner: boolean;
  isMember: boolean;
  status: ProjectStatus;
  deleted: boolean;
}): ProjectPermissionsDto {
  const ownerActive = v.isOwner && !v.deleted;
  const editable = ownerActive && !isFinished(v.status);
  const outsider = !v.isMember && !v.isOwner && !v.isAdmin && !v.deleted;
  return {
    canEdit: editable,
    canChangeStatus: editable,
    canManageRoles: editable,
    canDelete: ownerActive,
    canViewLog: v.isAdmin || v.isOwner || v.isMember,
    canViewApplications: ownerActive,
    canApply: outsider && !isFinished(v.status),
    canLeave: v.isMember && !v.isOwner && !v.deleted,
    canReport: outsider,
    canModerate: v.isAdmin && !v.deleted,
  };
}
