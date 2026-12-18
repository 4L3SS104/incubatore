import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toUserChip, userChipSelect } from '../profile/user-chip.js';
import type { TeamDto } from './dto/members.dto.js';
import { ProjectAccess } from './project-access.js';
import { isFinished, notOwner, projectConcluded, projectNotFound } from './project-rules.js';
import { RoleSeatsService } from './role-seats.service.js';

type Db = Prisma.TransactionClient;

export const memberNotFound = () =>
  apiError(HttpStatus.NOT_FOUND, 'MEMBER_NOT_FOUND', 'Questa persona non è nel team del progetto');
export const alreadyOwner = () =>
  apiError(HttpStatus.CONFLICT, 'ALREADY_OWNER', 'Sei già il proprietario: scegli un altro membro del team');
export const cannotRemoveOwner = () =>
  apiError(HttpStatus.CONFLICT, 'CANNOT_REMOVE_OWNER', 'Il proprietario non può uscire né essere rimosso: prima passa la proprietà');

/**
 * RF-12: gestione del team. Ogni azione ha la motivazione (validata nel DTO), va nello storico,
 * libera o tiene coerenti i posti (`RoleSeatsService`, RF-09) e avvisa chi è coinvolto, tutto in una transazione.
 * Nessuna riga si cancella: chi esce ha `leftAt` e resta tra gli "Ex membri".
 */
@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccess,
    private readonly seats: RoleSeatsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Scheda Team: membri attivi ed ex membri, per chi può vedere il progetto (come il dettaglio). */
  async list(viewer: AuthUser, projectId: string): Promise<TeamDto> {
    const project = await this.access.visible(this.prisma, projectId, viewer);
    const rows = await this.prisma.projectMember.findMany({
      where: { projectId },
      select: {
        userId: true,
        roleId: true,
        joinedAt: true,
        leftAt: true,
        user: { select: userChipSelect },
        role: { select: { title: true } },
      },
      orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
    });
    const members = rows.map((m) => ({
      user: toUserChip(m.user),
      roleId: m.roleId,
      roleTitle: m.role?.title ?? null,
      isOwner: m.leftAt === null && m.userId === project.ownerId,
      joinedAt: m.joinedAt.toISOString(),
      leftAt: m.leftAt?.toISOString() ?? null,
    }));
    return {
      active: members.filter((m) => m.leftAt === null),
      past: members.filter((m) => m.leftAt !== null).sort((a, b) => b.leftAt!.localeCompare(a.leftAt!)),
    };
  }

  /** Il proprietario rimuove un membro: il posto si libera e il ruolo torna APERTO; il rimosso riceve MEMBRO_RIMOSSO. */
  async remove(owner: AuthUser, projectId: string, userId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const project = await this.access.ownerEditable(tx, projectId, owner.id);
      if (userId === owner.id) throw cannotRemoveOwner();

      const roleId = await this.endMembership(tx, projectId, userId);
      await tx.projectLog.create({
        data: { projectId, action: 'RIMOZIONE', actorId: owner.id, targetUserId: userId, roleId, reason },
      });
      if (roleId) await this.seats.recalculate(tx, roleId, { reopenIfFree: true, actorId: owner.id });
      await this.notifications.notify(
        {
          recipientId: userId,
          type: 'MEMBRO_RIMOSSO',
          payload: { projectId, projectTitle: project.title, actorId: owner.id, reason },
        },
        tx,
      );
    });
  }

  /**
   * Un membro esce dal team. Il proprietario no: prima passa la proprietà.
   * Il posto si libera; tutti i membri rimasti (proprietario compreso) ricevono MEMBRO_USCITO.
   */
  async leave(user: AuthUser, projectId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const project = await tx.project.findUnique({ where: { id: projectId } });
      if (!project || project.deletedAt) throw projectNotFound();
      if (project.ownerId === user.id) throw cannotRemoveOwner();
      if (isFinished(project.status)) throw projectConcluded();

      const roleId = await this.endMembership(tx, projectId, user.id);
      await tx.projectLog.create({
        data: { projectId, action: 'USCITA', actorId: user.id, targetUserId: user.id, roleId, reason },
      });
      if (roleId) await this.seats.recalculate(tx, roleId, { reopenIfFree: true, actorId: user.id });

      const me = await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { firstName: true, lastName: true } });
      const payload = {
        projectId,
        projectTitle: project.title,
        actorId: user.id,
        actorName: `${me.firstName} ${me.lastName}`,
        reason,
      };
      const team = await tx.projectMember.findMany({ where: { projectId, leftAt: null }, select: { userId: true } });
      for (const { userId } of team) {
        if (userId !== user.id) {
          await this.notifications.notify({ recipientId: userId, type: 'MEMBRO_USCITO', payload }, tx);
        }
      }
    });
  }

  /**
   * Il proprietario passa la proprietà a un membro attivo. Il vecchio proprietario resta nel team (senza
   * uscire): uscire è un'azione a parte, con il suo motivo. Avvisati il nuovo proprietario e gli altri membri.
   */
  async transferOwnership(owner: AuthUser, projectId: string, newOwnerId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const project = await this.access.ownerEditable(tx, projectId, owner.id);
      if (newOwnerId === owner.id) throw alreadyOwner();
      const member = await tx.projectMember.findFirst({
        where: { projectId, userId: newOwnerId, leftAt: null },
        select: { id: true, roleId: true },
      });
      if (!member) throw memberNotFound();

      // Solo se il proprietario è ancora lui: due passaggi insieme non vanno a buon fine entrambi.
      const { count } = await tx.project.updateMany({
        where: { id: projectId, ownerId: owner.id },
        data: { ownerId: newOwnerId },
      });
      if (count === 0) throw notOwner();
      await tx.projectLog.create({
        data: { projectId, action: 'PASSAGGIO_PROPRIETA', actorId: owner.id, targetUserId: newOwnerId, reason },
      });

      const next = await tx.user.findUniqueOrThrow({ where: { id: newOwnerId }, select: { firstName: true, lastName: true } });
      const payload = {
        projectId,
        projectTitle: project.title,
        actorId: owner.id,
        newOwnerId,
        newOwnerName: `${next.firstName} ${next.lastName}`,
        reason,
      };
      const team = await tx.projectMember.findMany({ where: { projectId, leftAt: null }, select: { userId: true } });
      for (const { userId } of team) {
        if (userId !== owner.id) {
          await this.notifications.notify({ recipientId: userId, type: 'PROPRIETA_PASSATA', payload }, tx);
        }
      }
    });
  }

  /**
   * Chiude l'appartenenza di un membro attivo (`leftAt`) e restituisce il ruolo che occupava.
   * L'aggiornamento vale solo se è ancora attivo: con due richieste insieme, la seconda riceve 404.
   */
  private async endMembership(tx: Db, projectId: string, userId: string): Promise<string | null> {
    const member = await tx.projectMember.findFirst({
      where: { projectId, userId, leftAt: null },
      select: { id: true, roleId: true },
    });
    if (!member) throw memberNotFound();
    const { count } = await tx.projectMember.updateMany({
      where: { id: member.id, leftAt: null },
      data: { leftAt: new Date() },
    });
    if (count === 0) throw memberNotFound();
    return member.roleId;
  }
}
