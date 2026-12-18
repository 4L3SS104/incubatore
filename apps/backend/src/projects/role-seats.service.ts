import { Injectable } from '@nestjs/common';
import type { NotificationType, Prisma, ProjectRoleStatus } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service.js';
import { isFinished } from './project-rules.js';

type Db = Prisma.TransactionClient;

/** Perché le richieste in attesa vengono annullate: finisce nel payload della notifica. */
export type CancelCause = 'ROLE_FULL' | 'ROLE_CLOSED' | 'PROJECT_CONCLUDED' | 'PROJECT_ABANDONED' | 'PROJECT_DELETED';

export interface CancelledRequests {
  /** Candidati e invitati con richieste annullate (per la notifica PROGETTO_ELIMINATO). */
  affectedUserIds: string[];
}

interface RoleRef {
  id: string;
  title: string;
  project: { id: string; title: string };
}

/**
 * RF-09: **un solo punto** che tiene coerenti posti e stato dei ruoli.
 * Va chiamato (dentro la stessa transazione) dopo ogni ingresso, uscita, rimozione e cambio posti:
 * RF-09 qui, RF-10/11 quando si accetta, RF-12 quando qualcuno esce o viene rimosso.
 */
@Injectable()
export class RoleSeatsService {
  constructor(private readonly notifications: NotificationsService) {}

  /**
   * Ricalcola lo stato del ruolo dai membri attivi:
   * - posti tutti occupati e ruolo APERTO → CHIUSO, e le richieste in attesa diventano ANNULLATA;
   * - posti liberi e ruolo CHIUSO → di nuovo APERTO, ma solo con `reopenIfFree`
   *   (es. un membro esce: sì; il proprietario l'aveva chiuso a mano: no).
   *   Su un progetto concluso o abbandonato non si riapre niente.
   */
  async recalculate(
    db: Db,
    roleId: string,
    options: { reopenIfFree?: boolean; actorId?: string } = {},
  ): Promise<{ status: ProjectRoleStatus; seatsTaken: number }> {
    const role = await db.projectRole.findUniqueOrThrow({
      where: { id: roleId },
      select: {
        id: true,
        title: true,
        seats: true,
        status: true,
        project: { select: { id: true, title: true, status: true } },
        _count: { select: { members: { where: { leftAt: null } } } },
      },
    });
    const seatsTaken = role._count.members;

    if (seatsTaken >= role.seats && role.status === 'APERTO') {
      await db.projectRole.update({ where: { id: roleId }, data: { status: 'CHIUSO' } });
      await this.cancelPending(db, [role], 'ROLE_FULL', { notify: true, actorId: options.actorId });
      return { status: 'CHIUSO', seatsTaken };
    }
    if (
      seatsTaken < role.seats &&
      role.status === 'CHIUSO' &&
      options.reopenIfFree &&
      !isFinished(role.project.status)
    ) {
      await db.projectRole.update({ where: { id: roleId }, data: { status: 'APERTO' } });
      return { status: 'APERTO', seatsTaken };
    }
    return { status: role.status, seatsTaken };
  }

  /**
   * Candidature e inviti IN_ATTESA sui ruoli → ANNULLATA.
   * Con `notify` manda CANDIDATURA_ANNULLATA al candidato e INVITO_ANNULLATO a invitato e a chi ha invitato,
   * **una sola notifica per persona e ruolo**, mai a chi ha fatto l'azione (`actorId`).
   * Senza `notify` (progetto eliminato) restituisce le persone coinvolte: riceveranno PROGETTO_ELIMINATO.
   */
  async cancelPending(
    db: Db,
    roles: RoleRef[],
    cause: CancelCause,
    options: { notify: boolean; actorId?: string },
  ): Promise<CancelledRequests> {
    if (roles.length === 0) return { affectedUserIds: [] };
    const roleIds = roles.map((r) => r.id);
    const pending = { roleId: { in: roleIds }, status: 'IN_ATTESA' as const };

    const applications = await db.application.findMany({
      where: pending,
      select: { id: true, roleId: true, applicantId: true },
    });
    const invitations = await db.invitation.findMany({
      where: pending,
      select: { id: true, roleId: true, inviterId: true, inviteeId: true },
    });
    if (applications.length > 0) {
      await db.application.updateMany({
        where: { id: { in: applications.map((a) => a.id) } },
        data: { status: 'ANNULLATA' },
      });
    }
    if (invitations.length > 0) {
      await db.invitation.updateMany({
        where: { id: { in: invitations.map((i) => i.id) } },
        data: { status: 'ANNULLATA' },
      });
    }

    const affected = new Set([...applications.map((a) => a.applicantId), ...invitations.map((i) => i.inviteeId)]);
    if (options.notify) {
      const byId = new Map(roles.map((r) => [r.id, r]));
      const sent = new Set<string>();
      const send = async (recipientId: string, type: NotificationType, roleId: string) => {
        const key = `${recipientId}|${type}|${roleId}`;
        if (recipientId === options.actorId || sent.has(key)) return;
        sent.add(key);
        const role = byId.get(roleId)!;
        await this.notifications.notify(
          {
            recipientId,
            type,
            payload: {
              projectId: role.project.id,
              projectTitle: role.project.title,
              roleId,
              roleTitle: role.title,
              cause,
            },
          },
          db,
        );
      };
      for (const a of applications) await send(a.applicantId, 'CANDIDATURA_ANNULLATA', a.roleId);
      for (const i of invitations) {
        await send(i.inviteeId, 'INVITO_ANNULLATO', i.roleId);
        await send(i.inviterId, 'INVITO_ANNULLATO', i.roleId);
      }
    }
    return { affectedUserIds: [...affected] };
  }
}
