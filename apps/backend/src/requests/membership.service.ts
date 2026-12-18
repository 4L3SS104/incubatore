import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { apiError } from '../common/api-error.js';
import { isFinished, projectConcluded, projectNotFound } from '../projects/project-rules.js';
import { RoleSeatsService } from '../projects/role-seats.service.js';
import { alreadyMember, lockRole, roleClosed, roleFull } from './request-rules.js';

type Db = Prisma.TransactionClient;

export interface JoinTarget {
  id: string;
  title: string;
  projectId: string;
  project: { id: string; title: string };
}

/**
 * Ingresso nel team da una candidatura o da un invito accettati (RF-10, RF-11): un solo punto,
 * da chiamare dentro la transazione che segna la richiesta come ACCETTATA.
 */
@Injectable()
export class MembershipService {
  constructor(private readonly seats: RoleSeatsService) {}

  /**
   * Controlli sul ruolo **bloccato** (niente due ingressi sull'ultimo posto; chi chiama può averlo già bloccato,
   * e va fatto prima di toccare la richiesta per non incrociare i blocchi), poi:
   * riga in project_members, log INGRESSO, ricalcolo dei posti (RF-09: a ruolo pieno si chiude
   * e le altre richieste in attesa si annullano) e annullamento silenzioso delle altre richieste
   * della persona sullo stesso progetto (ora è nel team).
   */
  async join(db: Db, roleId: string, userId: string, actorId: string): Promise<JoinTarget> {
    await lockRole(db, roleId);
    const role = await db.projectRole.findUnique({
      where: { id: roleId },
      select: {
        id: true,
        title: true,
        seats: true,
        status: true,
        projectId: true,
        project: { select: { id: true, title: true, status: true, deletedAt: true } },
        _count: { select: { members: { where: { leftAt: null } } } },
      },
    });
    if (!role || role.project.deletedAt) throw projectNotFound();
    if (isFinished(role.project.status)) throw projectConcluded();
    if (role.status !== 'APERTO') throw roleClosed();
    if (role._count.members >= role.seats) throw roleFull();

    const user = await db.user.findUnique({ where: { id: userId }, select: { status: true } });
    if (user?.status !== 'ATTIVO') {
      throw apiError(HttpStatus.CONFLICT, 'USER_NOT_ACTIVE', 'L’account della persona non è attivo');
    }
    const member = await db.projectMember.findFirst({
      where: { projectId: role.projectId, userId, leftAt: null },
      select: { id: true },
    });
    if (member) throw alreadyMember();

    await db.projectMember.create({ data: { projectId: role.projectId, userId, roleId } });
    await db.projectLog.create({
      data: { projectId: role.projectId, action: 'INGRESSO', actorId, targetUserId: userId, roleId },
    });
    await this.seats.recalculate(db, roleId, { actorId });

    // Le altre richieste della persona su questo progetto non servono più.
    const sameProject = { status: 'IN_ATTESA' as const, role: { projectId: role.projectId } };
    await db.application.updateMany({ where: { ...sameProject, applicantId: userId }, data: { status: 'ANNULLATA' } });
    await db.invitation.updateMany({ where: { ...sameProject, inviteeId: userId }, data: { status: 'ANNULLATA' } });

    return { id: role.id, title: role.title, projectId: role.projectId, project: { id: role.project.id, title: role.project.title } };
  }
}
