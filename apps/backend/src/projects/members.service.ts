import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProjectAccess } from './project-access.js';
import { projectConcluded, projectNotFound } from './project-rules.js';
import { RoleSeatsService } from './role-seats.service.js';

type Db = Prisma.TransactionClient;

export const memberNotFound = () =>
  apiError(HttpStatus.NOT_FOUND, 'MEMBER_NOT_FOUND', 'Questa persona non è nel team del progetto');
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
      if (project.status === 'CONCLUSO') throw projectConcluded();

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
