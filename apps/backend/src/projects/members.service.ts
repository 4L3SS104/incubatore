import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProjectAccess } from './project-access.js';
import { RoleSeatsService } from './role-seats.service.js';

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

      const member = await tx.projectMember.findFirst({
        where: { projectId, userId, leftAt: null },
        select: { id: true, roleId: true },
      });
      if (!member) throw memberNotFound();
      // Solo se è ancora attivo: se è uscito nel frattempo non si scrive nulla.
      const { count } = await tx.projectMember.updateMany({
        where: { id: member.id, leftAt: null },
        data: { leftAt: new Date() },
      });
      if (count === 0) throw memberNotFound();

      await tx.projectLog.create({
        data: { projectId, action: 'RIMOZIONE', actorId: owner.id, targetUserId: userId, roleId: member.roleId, reason },
      });
      if (member.roleId) await this.seats.recalculate(tx, member.roleId, { reopenIfFree: true, actorId: owner.id });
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
}
