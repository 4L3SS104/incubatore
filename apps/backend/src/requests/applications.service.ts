import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, type RequestStatus } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProjectAccess } from '../projects/project-access.js';
import { isFinished, projectConcluded, roleNotFound } from '../projects/project-rules.js';
import type { ApplicationDto, ProjectRequestsDto } from './dto/requests.dto.js';
import { MembershipService } from './membership.service.js';
import {
  alreadyMember,
  applicationNotFound,
  assertPending,
  expiresFrom,
  fullName,
  lockRole,
  roleClosed,
  roleFull,
  statusWhere,
} from './request-rules.js';
import { applicationSelect, applicationWithSkillsSelect, invitationSelect, toApplication, toInvitation } from './request-view.js';

type Viewer = Pick<AuthUser, 'id' | 'role'>;

/**
 * RF-10: candidature a un ruolo. Il candidato si candida e può ritirare; il proprietario
 * (solo lui, non i membri) vede, accetta o rifiuta. Scadenza a 14 giorni (job in `RequestExpiryService`).
 */
@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccess,
    private readonly membership: MembershipService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Candidatura: ruolo APERTO con posti liberi, progetto visibile e non CONCLUSO,
   * chi si candida non è nel team e non ha già una candidatura in attesa sul ruolo.
   */
  async apply(user: AuthUser, roleId: string, message: string): Promise<ApplicationDto> {
    const now = new Date();
    const id = await this.prisma
      .$transaction(async (tx) => {
        const role = await tx.projectRole.findUnique({
          where: { id: roleId },
          select: {
            id: true,
            title: true,
            seats: true,
            status: true,
            projectId: true,
            project: { select: { id: true, title: true, status: true, ownerId: true, deletedAt: true, hiddenAt: true } },
            _count: { select: { members: { where: { leftAt: null } } } },
          },
        });
        if (!role || !ProjectAccess.canSee(role.project, user)) throw roleNotFound();
        if (isFinished(role.project.status)) throw projectConcluded();
        if (role.status !== 'APERTO') throw roleClosed();
        if (role._count.members >= role.seats) throw roleFull();
        const member = await tx.projectMember.findFirst({
          where: { projectId: role.projectId, userId: user.id, leftAt: null },
          select: { id: true },
        });
        if (member || role.project.ownerId === user.id) throw alreadyMember();

        // Una candidatura in attesa ma già scaduta non deve bloccare la nuova (indice unico parziale).
        await tx.application.updateMany({
          where: { roleId, applicantId: user.id, status: 'IN_ATTESA', expiresAt: { lte: now } },
          data: { status: 'SCADUTA' },
        });
        const created = await tx.application.create({
          data: { roleId, applicantId: user.id, message, expiresAt: expiresFrom(now) },
          select: { id: true, applicant: { select: { firstName: true, lastName: true } } },
        });
        await this.notifications.notify(
          {
            recipientId: role.project.ownerId,
            type: 'CANDIDATURA_RICEVUTA',
            payload: {
              applicationId: created.id,
              projectId: role.project.id,
              projectTitle: role.project.title,
              roleId: role.id,
              roleTitle: role.title,
              actorId: user.id,
              actorName: fullName(created.applicant),
            },
          },
          tx,
        );
        return created.id;
      })
      .catch((err: unknown) => {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw alreadyApplied();
        throw err;
      });
    return this.one(id, user);
  }

  /** Il candidato ritira la sua candidatura finché è in attesa. */
  async withdraw(user: AuthUser, id: string): Promise<ApplicationDto> {
    await this.prisma.$transaction(async (tx) => {
      const app = await tx.application.findUnique({ where: { id }, select: { applicantId: true, status: true, expiresAt: true } });
      if (!app || app.applicantId !== user.id) throw applicationNotFound();
      assertPending(app);
      await this.mark(tx, id, 'RITIRATA', null);
    });
    return this.one(id, user);
  }

  /**
   * Il proprietario accetta: il candidato entra nel team (log INGRESSO), i posti si ricalcolano;
   * se il ruolo si riempie si chiude e le altre richieste in attesa si annullano (RF-09).
   */
  async accept(user: AuthUser, id: string, message: string | null): Promise<ApplicationDto> {
    await this.prisma.$transaction(async (tx) => {
      const app = await this.forOwner(tx, id, user);
      assertPending(app);
      // Prima il ruolo, poi la richiesta: stesso ordine di blocco per tutti (niente deadlock con altre accettazioni).
      await lockRole(tx, app.roleId);
      await this.mark(tx, id, 'ACCETTATA', message);
      const role = await this.membership.join(tx, app.roleId, app.applicantId, user.id);
      await this.notifications.notify(
        {
          recipientId: app.applicantId,
          type: 'CANDIDATURA_ACCETTATA',
          payload: { applicationId: id, ...rolePayload(role), message },
        },
        tx,
      );
    });
    return this.one(id, user);
  }

  async reject(user: AuthUser, id: string, message: string | null): Promise<ApplicationDto> {
    await this.prisma.$transaction(async (tx) => {
      const app = await this.forOwner(tx, id, user);
      assertPending(app);
      await this.mark(tx, id, 'RIFIUTATA', message);
      await this.notifications.notify(
        {
          recipientId: app.applicantId,
          type: 'CANDIDATURA_RIFIUTATA',
          payload: { applicationId: id, ...rolePayload(app.role), message },
        },
        tx,
      );
    });
    return this.one(id, user);
  }

  // ─── Liste ───

  /** M1 "Le mie richieste" › Candidature inviate. */
  async mine(user: AuthUser, status?: RequestStatus): Promise<ApplicationDto[]> {
    const rows = await this.prisma.application.findMany({
      where: { applicantId: user.id, ...statusWhere(status) },
      select: applicationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });
    return rows.map((r) => toApplication(r, user));
  }

  /** Casella › Candidature ricevute: in attesa su tutti i miei progetti (non eliminati). */
  async received(user: AuthUser): Promise<ApplicationDto[]> {
    const rows = await this.prisma.application.findMany({
      where: { ...statusWhere('IN_ATTESA'), role: { project: { ownerId: user.id, deletedAt: null } } },
      select: applicationWithSkillsSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });
    return rows.map((r) => toApplication(r, user));
  }

  /** Scheda Candidature del dettaglio: solo il proprietario. Candidature e inviti inviati in attesa. */
  async forProject(user: AuthUser, projectId: string): Promise<ProjectRequestsDto> {
    await this.access.owner(this.prisma, projectId, user.id);
    const pending = { ...statusWhere('IN_ATTESA'), role: { projectId } };
    const [applications, invitations] = await Promise.all([
      this.prisma.application.findMany({
        where: pending,
        select: applicationWithSkillsSelect,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.invitation.findMany({ where: pending, select: invitationSelect, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
    ]);
    return {
      applications: applications.map((r) => toApplication(r, user)),
      invitations: invitations.map((r) => toInvitation(r, user)),
    };
  }

  // ─── Interni ───

  /** Candidatura vista dal candidato o dal proprietario (con le competenze). */
  private async one(id: string, viewer: Viewer): Promise<ApplicationDto> {
    const row = await this.prisma.application.findUniqueOrThrow({ where: { id }, select: applicationWithSkillsSelect });
    const isOwner = row.role.project.ownerId === viewer.id;
    const dto = toApplication(row, viewer);
    return isOwner ? dto : { ...dto, applicantSkills: [] };
  }

  /** Solo il proprietario attuale del progetto (non eliminato) risponde; il candidato riceve 403, gli altri 404. */
  private async forOwner(tx: Prisma.TransactionClient, id: string, user: AuthUser) {
    const app = await tx.application.findUnique({
      where: { id },
      select: {
        roleId: true,
        applicantId: true,
        status: true,
        expiresAt: true,
        role: { select: { id: true, title: true, project: { select: { id: true, title: true, ownerId: true, deletedAt: true } } } },
      },
    });
    if (!app || app.role.project.deletedAt) throw applicationNotFound();
    if (app.role.project.ownerId !== user.id) {
      if (app.applicantId === user.id) {
        throw apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Solo il proprietario del progetto risponde alle candidature');
      }
      throw applicationNotFound();
    }
    return app;
  }

  /** Cambio di stato solo se ancora IN_ATTESA (due risposte contemporanee: vince la prima). */
  private async mark(tx: Prisma.TransactionClient, id: string, status: RequestStatus, message: string | null) {
    const { count } = await tx.application.updateMany({
      where: { id, status: 'IN_ATTESA' },
      data: { status, respondedAt: new Date(), ...(status === 'RITIRATA' ? {} : { responseMessage: message }) },
    });
    if (count !== 1) throw apiError(HttpStatus.CONFLICT, 'REQUEST_NOT_PENDING', 'La richiesta non è più in attesa');
  }
}

const alreadyApplied = () =>
  apiError(HttpStatus.CONFLICT, 'ALREADY_APPLIED', 'Hai già una candidatura in attesa per questo ruolo');

export const rolePayload = (role: { id: string; title: string; project: { id: string; title: string } }) => ({
  projectId: role.project.id,
  projectTitle: role.project.title,
  roleId: role.id,
  roleTitle: role.title,
});

