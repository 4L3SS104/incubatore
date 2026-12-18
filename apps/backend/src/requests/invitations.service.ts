import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, type RequestStatus } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { effectiveAvailability } from '../profile/availability.js';
import { FINISHED_STATUSES, isFinished, projectConcluded, roleNotFound } from '../projects/project-rules.js';
import { rolePayload } from './applications.service.js';
import type { InvitableProjectDto, InvitationDto, InviteResultDto, InviteWarning } from './dto/requests.dto.js';
import { MembershipService } from './membership.service.js';
import {
  alreadyMember,
  assertPending,
  expiresFrom,
  fullName,
  invitationNotFound,
  lockRole,
  roleClosed,
  roleFull,
  statusWhere,
} from './request-rules.js';
import { invitationSelect, toInvitation } from './request-view.js';

/**
 * RF-11: inviti a un ruolo, lo specchio della candidatura. Il proprietario invita (dal profilo) e può ritirare;
 * solo l'invitato accetta o rifiuta. Stessa scadenza e stesso ingresso nel team (`MembershipService`).
 */
@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly membership: MembershipService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Invito: solo il proprietario, ruolo APERTO con posti liberi, progetto non CONCLUSO.
   * Non a sé stessi, all'admin, a chi non è attivo o è già nel team; niente inviti doppi sullo stesso ruolo.
   * Persona non disponibile o già invitata su un altro ruolo del progetto: **avviso**, l'invito parte.
   */
  async invite(user: AuthUser, roleId: string, inviteeId: string, message: string | null): Promise<InviteResultDto> {
    const now = new Date();
    const result = await this.prisma
      .$transaction(async (tx) => {
        const role = await tx.projectRole.findUnique({
          where: { id: roleId },
          select: {
            id: true,
            title: true,
            seats: true,
            status: true,
            projectId: true,
            project: { select: { id: true, title: true, status: true, ownerId: true, deletedAt: true } },
            _count: { select: { members: { where: { leftAt: null } } } },
          },
        });
        if (!role || role.project.deletedAt) throw roleNotFound();
        if (role.project.ownerId !== user.id) {
          throw apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Solo il proprietario del progetto può invitare');
        }
        if (isFinished(role.project.status)) throw projectConcluded();
        if (role.status !== 'APERTO') throw roleClosed();
        if (role._count.members >= role.seats) throw roleFull();

        const invitee = await tx.user.findUnique({
          where: { id: inviteeId },
          select: { id: true, role: true, status: true, availability: true, availableUntil: true },
        });
        if (!invitee || invitee.id === user.id || invitee.role === 'ADMIN' || invitee.status !== 'ATTIVO') {
          throw apiError(HttpStatus.BAD_REQUEST, 'USER_NOT_INVITABLE', 'Questa persona non si può invitare');
        }
        const member = await tx.projectMember.findFirst({
          where: { projectId: role.projectId, userId: inviteeId, leftAt: null },
          select: { id: true },
        });
        if (member) throw alreadyMember();

        await tx.invitation.updateMany({
          where: { roleId, inviteeId, status: 'IN_ATTESA', expiresAt: { lte: now } },
          data: { status: 'SCADUTA' },
        });
        const otherRole = await tx.invitation.count({
          where: { inviteeId, roleId: { not: roleId }, role: { projectId: role.projectId }, ...statusWhere('IN_ATTESA', now) },
        });

        const created = await tx.invitation.create({
          data: { roleId, inviterId: user.id, inviteeId, message, expiresAt: expiresFrom(now) },
          select: { id: true, inviter: { select: { firstName: true, lastName: true } } },
        });
        await this.notifications.notify(
          {
            recipientId: inviteeId,
            type: 'INVITO_RICEVUTO',
            payload: { invitationId: created.id, ...rolePayload(role), actorId: user.id, actorName: fullName(created.inviter) },
          },
          tx,
        );

        const warnings: InviteWarning[] = [];
        if (effectiveAvailability(invitee, now) === 'NON_DISPONIBILE') warnings.push('NON_DISPONIBILE');
        if (otherRole > 0) warnings.push('ALREADY_INVITED_TO_PROJECT');
        return { id: created.id, warnings };
      })
      .catch((err: unknown) => {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw apiError(HttpStatus.CONFLICT, 'ALREADY_INVITED', 'Questa persona ha già un invito in attesa per il ruolo');
        }
        throw err;
      });
    return { invitation: await this.one(result.id, user), warnings: result.warnings };
  }

  /** Il proprietario (attuale) del progetto ritira un invito in attesa. */
  async withdraw(user: AuthUser, id: string): Promise<InvitationDto> {
    await this.prisma.$transaction(async (tx) => {
      const inv = await this.load(tx, id);
      if (inv.role.project.ownerId !== user.id) throw invitationNotFound();
      assertPending(inv);
      await this.mark(tx, id, 'RITIRATA', null);
    });
    return this.one(id, user);
  }

  /** L'invitato accetta: entra nel team, posti ricalcolati, notifica a chi ha invitato. */
  async accept(user: AuthUser, id: string, message: string | null): Promise<InvitationDto> {
    await this.prisma.$transaction(async (tx) => {
      const inv = await this.forInvitee(tx, id, user);
      assertPending(inv);
      // Prima il ruolo, poi la richiesta: stesso ordine di blocco delle candidature.
      await lockRole(tx, inv.roleId);
      await this.mark(tx, id, 'ACCETTATA', message);
      const role = await this.membership.join(tx, inv.roleId, user.id, user.id);
      await this.notifications.notify(
        {
          recipientId: inv.inviterId,
          type: 'INVITO_ACCETTATO',
          payload: { invitationId: id, ...rolePayload(role), actorId: user.id, actorName: fullName(inv.invitee), message },
        },
        tx,
      );
    });
    return this.one(id, user);
  }

  async reject(user: AuthUser, id: string, message: string | null): Promise<InvitationDto> {
    await this.prisma.$transaction(async (tx) => {
      const inv = await this.forInvitee(tx, id, user);
      assertPending(inv);
      await this.mark(tx, id, 'RIFIUTATA', message);
      await this.notifications.notify(
        {
          recipientId: inv.inviterId,
          type: 'INVITO_RIFIUTATO',
          payload: { invitationId: id, ...rolePayload(inv.role), actorId: user.id, actorName: fullName(inv.invitee), message },
        },
        tx,
      );
    });
    return this.one(id, user);
  }

  // ─── Liste ───

  /** Casella › Inviti ricevuti. */
  async received(user: AuthUser, status?: RequestStatus): Promise<InvitationDto[]> {
    const rows = await this.prisma.invitation.findMany({
      where: { inviteeId: user.id, ...statusWhere(status) },
      select: invitationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });
    return rows.map((r) => toInvitation(r, user));
  }

  /** M1 "Le mie richieste" › Inviti inviati. */
  async sent(user: AuthUser, status?: RequestStatus): Promise<InvitationDto[]> {
    const rows = await this.prisma.invitation.findMany({
      where: { inviterId: user.id, ...statusWhere(status) },
      select: invitationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });
    return rows.map((r) => toInvitation(r, user));
  }

  /**
   * Modale "Invita nel progetto": i miei progetti non conclusi con ruoli APERTI e posti liberi.
   * Con `userId` segna dove la persona è già nel team o già invitata.
   */
  async invitable(user: AuthUser, userId?: string): Promise<InvitableProjectDto[]> {
    if (user.role === 'ADMIN') return [];
    const now = new Date();
    const projects = await this.prisma.project.findMany({
      where: { ownerId: user.id, deletedAt: null, status: { notIn: FINISHED_STATUSES }, roles: { some: { status: 'APERTO' } } },
      select: {
        id: true,
        title: true,
        roles: {
          where: { status: 'APERTO' },
          select: {
            id: true,
            title: true,
            seats: true,
            _count: { select: { members: { where: { leftAt: null } } } },
            invitations: userId ? { where: { inviteeId: userId, ...statusWhere('IN_ATTESA', now) }, select: { id: true } } : false,
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
        members: userId ? { where: { userId, leftAt: null }, select: { id: true } } : false,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return projects
      .map((p) => ({
        id: p.id,
        title: p.title,
        userIsMember: (p.members?.length ?? 0) > 0,
        roles: p.roles
          .map((r) => ({
            id: r.id,
            title: r.title,
            seatsFree: Math.max(r.seats - r._count.members, 0),
            alreadyInvited: (r.invitations?.length ?? 0) > 0,
          }))
          .filter((r) => r.seatsFree > 0),
      }))
      .filter((p) => p.roles.length > 0);
  }

  // ─── Interni ───

  private async one(id: string, viewer: AuthUser): Promise<InvitationDto> {
    const row = await this.prisma.invitation.findUniqueOrThrow({ where: { id }, select: invitationSelect });
    return toInvitation(row, viewer);
  }

  private async load(tx: Prisma.TransactionClient, id: string) {
    const inv = await tx.invitation.findUnique({
      where: { id },
      select: {
        roleId: true,
        inviterId: true,
        inviteeId: true,
        status: true,
        expiresAt: true,
        invitee: { select: { firstName: true, lastName: true } },
        role: { select: { id: true, title: true, project: { select: { id: true, title: true, ownerId: true, deletedAt: true } } } },
      },
    });
    if (!inv || inv.role.project.deletedAt) throw invitationNotFound();
    return inv;
  }

  /** Solo l'invitato risponde: chi ha invitato riceve 403, gli altri 404. */
  private async forInvitee(tx: Prisma.TransactionClient, id: string, user: AuthUser) {
    const inv = await this.load(tx, id);
    if (inv.inviteeId !== user.id) {
      if (inv.inviterId === user.id || inv.role.project.ownerId === user.id) {
        throw apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Solo la persona invitata risponde all’invito');
      }
      throw invitationNotFound();
    }
    return inv;
  }

  private async mark(tx: Prisma.TransactionClient, id: string, status: RequestStatus, message: string | null) {
    const { count } = await tx.invitation.updateMany({
      where: { id, status: 'IN_ATTESA' },
      data: { status, respondedAt: new Date(), ...(status === 'RITIRATA' ? {} : { responseMessage: message }) },
    });
    if (count !== 1) throw apiError(HttpStatus.CONFLICT, 'REQUEST_NOT_PENDING', 'La richiesta non è più in attesa');
  }
}
