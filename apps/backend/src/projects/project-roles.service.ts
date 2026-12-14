import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type CreateRoleDto, PROJECT_LIMITS, type RoleSkillInputDto, type UpdateRoleDto } from './dto/project-input.dto.js';
import type { ProjectDetailDto } from './dto/project-output.dto.js';
import { ProjectAccess } from './project-access.js';
import { roleNotFound } from './project-rules.js';
import { ProjectViewService } from './project-view.service.js';
import { RoleSeatsService } from './role-seats.service.js';

type Db = Prisma.TransactionClient;

/**
 * Le competenze scelte devono essere nel catalogo e utilizzabili (approvate, attive, area attiva).
 * `alreadyOnRole`: quelle già sul ruolo restano valide anche se nel frattempo sono state disattivate.
 */
export async function assertSkillsSelectable(db: Db, skillIds: string[], alreadyOnRole: string[] = []): Promise<void> {
  const toCheck = [...new Set(skillIds)].filter((id) => !alreadyOnRole.includes(id));
  if (toCheck.length === 0) return;
  const found = await db.skill.count({
    where: { id: { in: toCheck }, status: 'APPROVATA', active: true, area: { active: true } },
  });
  if (found !== toCheck.length) {
    throw apiError(HttpStatus.BAD_REQUEST, 'SKILL_NOT_AVAILABLE', 'Una delle competenze scelte non è nel catalogo');
  }
}

export const roleSkillsData = (skills: RoleSkillInputDto[]) =>
  skills.map((s) => ({ skillId: s.skillId, minLevel: s.minLevel ?? null }));

/**
 * RF-09, ruoli ricercati: il proprietario aggiunge, modifica, chiude e riapre i ruoli.
 * Niente modifiche su un progetto CONCLUSO; i posti non scendono mai sotto quelli occupati.
 * Ogni operazione restituisce il dettaglio aggiornato del progetto.
 */
@Injectable()
export class ProjectRolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccess,
    private readonly seats: RoleSeatsService,
    private readonly view: ProjectViewService,
  ) {}

  async add(user: AuthUser, projectId: string, dto: CreateRoleDto): Promise<ProjectDetailDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.access.ownerEditable(tx, projectId, user.id);
      const count = await tx.projectRole.count({ where: { projectId } });
      if (count >= PROJECT_LIMITS.rolesMax) {
        throw apiError(HttpStatus.BAD_REQUEST, 'TOO_MANY_ROLES', `Al massimo ${PROJECT_LIMITS.rolesMax} ruoli per progetto`);
      }
      await assertSkillsSelectable(tx, dto.skills.map((s) => s.skillId));
      await tx.projectRole.create({
        data: {
          projectId,
          title: dto.title,
          description: dto.description ?? null,
          seats: dto.seats,
          skills: { create: roleSkillsData(dto.skills) },
        },
      });
      return this.view.detail(projectId, user, tx);
    });
  }

  /**
   * Modifica titolo, descrizione, posti e competenze.
   * Cambio posti → riga POSTI_MODIFICATI nello storico e ricalcolo dello stato del ruolo:
   * se ora è pieno si chiude; se era chiuso perché pieno e ora ha posti liberi, si riapre.
   */
  async update(user: AuthUser, projectId: string, roleId: string, dto: UpdateRoleDto): Promise<ProjectDetailDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.access.ownerEditable(tx, projectId, user.id);
      const role = await this.findRole(tx, projectId, roleId);
      const taken = role._count.members;

      if (dto.seats !== undefined && dto.seats < taken) {
        throw apiError(
          HttpStatus.BAD_REQUEST,
          'SEATS_BELOW_TAKEN',
          `I posti non possono scendere sotto quelli già occupati (${taken})`,
        );
      }
      if (dto.skills) {
        await assertSkillsSelectable(
          tx,
          dto.skills.map((s) => s.skillId),
          role.skills.map((s) => s.skillId),
        );
      }

      await tx.projectRole.update({
        where: { id: roleId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.description !== undefined ? { description: dto.description ?? null } : {}),
          ...(dto.seats !== undefined ? { seats: dto.seats } : {}),
          ...(dto.skills
            ? { skills: { deleteMany: {}, create: roleSkillsData(dto.skills) } }
            : {}),
        },
      });

      if (dto.seats !== undefined && dto.seats !== role.seats) {
        await tx.projectLog.create({
          data: {
            projectId,
            action: 'POSTI_MODIFICATI',
            actorId: user.id,
            roleId,
            oldSeats: role.seats,
            newSeats: dto.seats,
          },
        });
        const wasClosedBecauseFull = role.status === 'CHIUSO' && taken >= role.seats;
        await this.seats.recalculate(tx, roleId, { reopenIfFree: wasClosedBecauseFull, actorId: user.id });
      }
      return this.view.detail(projectId, user, tx);
    });
  }

  /** Chiusura a mano: le richieste in attesa su quel ruolo diventano ANNULLATA. */
  async close(user: AuthUser, projectId: string, roleId: string): Promise<ProjectDetailDto> {
    return this.prisma.$transaction(async (tx) => {
      const project = await this.access.ownerEditable(tx, projectId, user.id);
      const role = await this.findRole(tx, projectId, roleId);
      if (role.status === 'CHIUSO') {
        throw apiError(HttpStatus.CONFLICT, 'ROLE_ALREADY_CLOSED', 'Il ruolo è già chiuso');
      }
      await tx.projectRole.update({ where: { id: roleId }, data: { status: 'CHIUSO' } });
      await this.seats.cancelPending(
        tx,
        [{ id: roleId, title: role.title, project: { id: projectId, title: project.title } }],
        'ROLE_CLOSED',
        { notify: true, actorId: user.id },
      );
      return this.view.detail(projectId, user, tx);
    });
  }

  /** Riapertura a mano: solo se ci sono posti liberi (altrimenti prima si aumentano i posti). */
  async reopen(user: AuthUser, projectId: string, roleId: string): Promise<ProjectDetailDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.access.ownerEditable(tx, projectId, user.id);
      const role = await this.findRole(tx, projectId, roleId);
      if (role.status === 'APERTO') {
        throw apiError(HttpStatus.CONFLICT, 'ROLE_ALREADY_OPEN', 'Il ruolo è già aperto');
      }
      if (role._count.members >= role.seats) {
        throw apiError(HttpStatus.CONFLICT, 'ROLE_FULL', 'Il ruolo non ha posti liberi: aumenta prima i posti');
      }
      await tx.projectRole.update({ where: { id: roleId }, data: { status: 'APERTO' } });
      return this.view.detail(projectId, user, tx);
    });
  }

  private async findRole(db: Db, projectId: string, roleId: string) {
    const role = await db.projectRole.findFirst({
      where: { id: roleId, projectId },
      select: {
        id: true,
        title: true,
        seats: true,
        status: true,
        skills: { select: { skillId: true } },
        _count: { select: { members: { where: { leftAt: null } } } },
      },
    });
    if (!role) throw roleNotFound();
    return role;
  }
}
