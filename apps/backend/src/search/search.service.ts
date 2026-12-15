import { Injectable } from '@nestjs/common';
import type { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  PeoplePageDto,
  PeopleSearchQueryDto,
  ProjectsPageDto,
  ProjectsSearchQueryDto,
  RolesPageDto,
  RolesSearchQueryDto,
} from './dto/search.dto.js';
import { peopleWhere } from './people-filters.js';
import { comparePeople, personSelect, toPersonResult } from './people-results.js';
import { projectsWhere, rolesWhere } from './project-filters.js';
import { projectThumbSelect, roleResultSelect, toProjectThumb, toRoleResult, type RoleViewerContext } from './project-results.js';

export const DEFAULT_PAGE_SIZE = 20;

type Viewer = { id: string; role: UserRole };

const newestFirst = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

/** Pagina di una lista già ordinata (pagina da 1). */
const pageOf = <T>(list: T[], page: number, pageSize: number) => list.slice((page - 1) * pageSize, page * pageSize);

/**
 * Le ricerche di Esplora.
 * - Persone (RF-13): il DB filtra; l'ordine ("più competenze cercate dimostrate" prima) Prisma non lo sa fare,
 *   quindi si ordina qui e poi si taglia la pagina.
 * - Progetti (RF-14): filtro, ordine e pagina nel DB.
 * - Ruoli (RF-14): il DB filtra; "adatti a me" dipende dalle competenze di chi guarda e si calcola qui, poi la pagina.
 * Va bene con i numeri di una scuola (centinaia di utenti e ruoli).
 */
@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async people(query: PeopleSearchQueryDto, viewer: { role: UserRole }, now: Date = new Date()): Promise<PeoplePageDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const searched = query.skillIds ?? [];

    const rows = await this.prisma.user.findMany({ where: peopleWhere(query, viewer, now), select: personSelect });
    const items = pageOf(rows.sort(comparePeople(searched, now)), page, pageSize).map((row) =>
      toPersonResult(row, searched, now),
    );
    return { items, total: rows.length, page, pageSize };
  }

  async projects(query: ProjectsSearchQueryDto, viewer: Viewer): Promise<ProjectsPageDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = projectsWhere(query, viewer);

    const [rows, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        select: projectThumbSelect,
        orderBy: newestFirst,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.project.count({ where }),
    ]);
    return { items: rows.map(toProjectThumb), total, page, pageSize };
  }

  async roles(query: RolesSearchQueryDto, viewer: Viewer, now: Date = new Date()): Promise<RolesPageDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;

    const [rows, ctx] = await Promise.all([
      this.prisma.projectRole.findMany({ where: rolesWhere(query, viewer), select: roleResultSelect, orderBy: newestFirst }),
      this.viewerContext(viewer, now),
    ]);
    const results = rows.map((row) => toRoleResult(row, ctx));
    const found = query.fitsMe ? results.filter((r) => r.matchesMe) : results;
    return { items: pageOf(found, page, pageSize), total: found.length, page, pageSize };
  }

  /** Competenze, team e candidature in attesa di chi guarda. L'admin non partecipa ai progetti: niente letture. */
  private async viewerContext(viewer: Viewer, now: Date): Promise<RoleViewerContext> {
    if (viewer.role === 'ADMIN') {
      return { viewer, mySkills: new Map(), myProjectIds: new Set(), myPendingRoleIds: new Set() };
    }
    const [skills, memberships, pending] = await Promise.all([
      this.prisma.userSkill.findMany({ where: { userId: viewer.id }, select: { skillId: true, level: true } }),
      this.prisma.projectMember.findMany({ where: { userId: viewer.id, leftAt: null }, select: { projectId: true } }),
      // Una candidatura in attesa ma già scaduta non blocca (come in RF-10).
      this.prisma.application.findMany({
        where: { applicantId: viewer.id, status: 'IN_ATTESA', expiresAt: { gt: now } },
        select: { roleId: true },
      }),
    ]);
    return {
      viewer,
      mySkills: new Map(skills.map((s) => [s.skillId, s.level])),
      myProjectIds: new Set(memberships.map((m) => m.projectId)),
      myPendingRoleIds: new Set(pending.map((a) => a.roleId)),
    };
  }
}
