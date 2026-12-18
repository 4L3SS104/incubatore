import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { AuditLogService } from '../audit/audit-log.service.js';
import { createOneTimeToken } from '../auth/tokens.js';
import { apiError } from '../common/api-error.js';
import { MailService } from '../mail/mail.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FINISHED_STATUSES } from '../projects/project-rules.js';
import { RoleSeatsService } from '../projects/role-seats.service.js';
import { StorageService } from '../storage/storage.service.js';
import type { CreatedAccountDto, CreateUserDto, PasswordLinkDto } from './dto/accounts.dto.js';
import {
  adminUserSelect,
  assertNotLastAdmin,
  assertStillAdmin,
  cancelPendingRequests,
  findUser,
  lockActiveAdmins,
  selfError,
  toAdminUser,
  who,
} from './users.service.js';

type Tx = Prisma.TransactionClient;

/** Validità del link per scegliere la password, quando lo crea un admin. */
export const ADMIN_LINK_TTL_MS = 24 * 60 * 60 * 1000;

/** Nome che resta al posto di quello vero (membri di un progetto, chat, storico). */
export const DELETED_NAME = { firstName: 'Utente', lastName: 'eliminato' } as const;

/**
 * RF-03: creazione ed eliminazione degli account da parte dell'admin.
 * RF-04: link monouso per scegliere una nuova password, da consegnare alla persona.
 *
 * L'admin non conosce mai la password: la sceglie la persona dal link. Nel DB va solo l'hash del token
 * e il link si vede una volta sola, nella risposta.
 */
@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly mail: MailService,
    private readonly notifications: NotificationsService,
    private readonly seats: RoleSeatsService,
    private readonly storage: StorageService,
  ) {}

  /** Account già ATTIVO: l'admin conosce la persona, quindi niente verifica dell'email né approvazione. */
  async create(adminId: string, dto: CreateUserDto): Promise<CreatedAccountDto> {
    const domain = dto.email.slice(dto.email.lastIndexOf('@') + 1);
    const allowed = await this.prisma.allowedEmailDomain.findFirst({ where: { domain, active: true } });
    if (!allowed) {
      throw apiError(HttpStatus.BAD_REQUEST, 'EMAIL_DOMAIN_NOT_ALLOWED', "Il dominio dell'email non è ammesso");
    }
    const passwordHash = await unusablePassword();
    try {
      return await this.prisma.$transaction(async (tx) => {
        await assertStillAdmin(tx, adminId);
        const user = await tx.user.create({
          data: {
            email: dto.email,
            firstName: dto.firstName,
            lastName: dto.lastName,
            role: dto.role,
            passwordHash,
            status: 'ATTIVO',
            emailVerifiedAt: new Date(),
          },
          select: adminUserSelect,
        });
        const passwordLink = await this.issueLink(tx, user.id, { isNew: true });
        await this.audit.record(
          {
            adminId,
            action: 'ACCOUNT_CREATO',
            targetType: 'user',
            targetId: user.id,
            details: { ...who(user), role: user.role },
          },
          tx,
        );
        return { user: toAdminUser(user), passwordLink };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw apiError(HttpStatus.CONFLICT, 'EMAIL_ALREADY_REGISTERED', 'Email già registrata');
      }
      throw err;
    }
  }

  /** Link monouso per chi non riesce più a entrare. Annulla i link precedenti; la password attuale vale finché non lo si usa. */
  async createPasswordLink(adminId: string, userId: string): Promise<PasswordLinkDto> {
    return this.prisma.$transaction(async (tx) => {
      if (userId === adminId) throw selfError();
      await assertStillAdmin(tx, adminId);
      const user = await findUser(tx, userId);
      if (user.status !== 'ATTIVO') {
        throw apiError(HttpStatus.CONFLICT, 'USER_NOT_ACTIVE', 'Il link si può creare solo per un account attivo');
      }
      const link = await this.issueLink(tx, userId);
      await this.audit.record(
        { adminId, action: 'LINK_PASSWORD_CREATO', targetType: 'user', targetId: userId, details: who(user) },
        tx,
      );
      return link;
    });
  }

  /**
   * Elimina un account, con motivazione. I dati personali si cancellano per davvero (nome, email, password,
   * bio, foto, link, competenze, prove, notifiche); la riga resta, come "Utente eliminato", perché progetti,
   * messaggi e storico degli altri la usano.
   * I suoi progetti ancora aperti diventano ABBANDONATO; dai progetti degli altri esce e il posto si libera.
   */
  async remove(adminId: string, userId: string, reason: string): Promise<void> {
    const passwordHash = await unusablePassword();
    const files = await this.prisma.$transaction(
      async (tx) => {
        if (userId === adminId) throw selfError();
        await lockActiveAdmins(tx);
        await assertStillAdmin(tx, adminId);
        const user = await findUser(tx, userId);
        if (user.status === 'ELIMINATO') throw apiError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'Utente non trovato');
        if (user.role === 'ADMIN' && user.status === 'ATTIVO') await assertNotLastAdmin(tx);

        await cancelPendingRequests(tx, userId);
        await this.abandonProjects(tx, adminId, userId);
        await this.leaveTeams(tx, adminId, userId);

        const proofs = await tx.skillProof.findMany({
          where: { userSkill: { userId }, imagePath: { not: null } },
          select: { imagePath: true },
        });
        await tx.refreshToken.deleteMany({ where: { userId } });
        await tx.authToken.deleteMany({ where: { userId } });
        await tx.notification.deleteMany({ where: { recipientId: userId } });
        await tx.userSkill.deleteMany({ where: { userId } }); // con le prove
        await tx.profileLink.deleteMany({ where: { userId } });
        await forgetNameInNotifications(tx, userId);
        await tx.user.update({
          where: { id: userId },
          data: {
            ...DELETED_NAME,
            // `.invalid` non esiste per definizione: nessuna email può partire. L'indirizzo vero torna libero.
            email: `${userId}@eliminato.invalid`,
            passwordHash,
            status: 'ELIMINATO',
            statusReason: null,
            emailVerifiedAt: null,
            privacyAcceptedAt: null,
            bio: null,
            avatarPath: null,
            studyPathId: null,
            studyYear: null,
            availability: 'DA_AGGIORNARE',
            availableUntil: null,
            hoursPerWeek: null,
            availabilityPurposes: [],
            contributionTypes: [],
          },
        });
        await this.audit.record(
          { adminId, action: 'ACCOUNT_ELIMINATO', targetType: 'user', targetId: userId, reason, details: who(user) },
          tx,
        );
        return [user.avatarPath, ...proofs.map((p) => p.imagePath)].filter((p): p is string => p !== null);
      },
      { timeout: 15_000 },
    );
    // Dopo la transazione: se fallisce, i file devono restare.
    for (const path of files) await this.storage.remove(path);
  }

  /** `isNew`: la pagina del link chiede subito anche di accettare l'informativa (RN-05). */
  private async issueLink(tx: Tx, userId: string, { isNew = false } = {}): Promise<PasswordLinkDto> {
    const now = new Date();
    const { token, hash } = createOneTimeToken();
    await tx.authToken.updateMany({
      where: { userId, type: 'RESET_PASSWORD', usedAt: null },
      data: { usedAt: now },
    });
    const expiresAt = new Date(now.getTime() + ADMIN_LINK_TTL_MS);
    await tx.authToken.create({ data: { userId, type: 'RESET_PASSWORD', tokenHash: hash, expiresAt } });
    return { url: this.mail.link('reimposta-password', { token, ...(isNew ? { nuovo: '1' } : {}) }), expiresAt: expiresAt.toISOString() };
  }

  /** Progetti suoi non ancora finiti: nessuno potrebbe più gestirli. */
  private async abandonProjects(tx: Tx, adminId: string, ownerId: string): Promise<void> {
    const projects = await tx.project.findMany({
      where: { ownerId, deletedAt: null, status: { notIn: FINISHED_STATUSES } },
      select: { id: true, title: true, status: true, roles: { select: { id: true, title: true } } },
    });
    for (const p of projects) {
      await tx.project.update({ where: { id: p.id }, data: { status: 'ABBANDONATO', concludedAt: new Date() } });
      await tx.projectRole.updateMany({ where: { projectId: p.id }, data: { status: 'CHIUSO' } });
      await tx.projectLog.create({
        data: { projectId: p.id, action: 'CAMBIO_STATO', actorId: adminId, fromStatus: p.status, toStatus: 'ABBANDONATO' },
      });
      await this.seats.cancelPending(
        tx,
        p.roles.map((r) => ({ ...r, project: { id: p.id, title: p.title } })),
        'PROJECT_ABANDONED',
        { notify: true, actorId: ownerId },
      );
      const members = await tx.projectMember.findMany({
        where: { projectId: p.id, leftAt: null, userId: { not: ownerId } },
        select: { userId: true },
      });
      for (const { userId } of members) {
        await this.notifications.notify(
          {
            recipientId: userId,
            type: 'STATO_PROGETTO_CAMBIATO',
            payload: { projectId: p.id, projectTitle: p.title, fromStatus: p.status, toStatus: 'ABBANDONATO' },
          },
          tx,
        );
      }
    }
  }

  /** Esce dai progetti degli altri ancora in corso: il posto si libera e il team lo sa. */
  private async leaveTeams(tx: Tx, adminId: string, userId: string): Promise<void> {
    const memberships = await tx.projectMember.findMany({
      where: {
        userId,
        leftAt: null,
        project: { ownerId: { not: userId }, deletedAt: null, status: { notIn: FINISHED_STATUSES } },
      },
      select: { id: true, roleId: true, project: { select: { id: true, title: true } } },
    });
    for (const m of memberships) {
      await tx.projectMember.update({ where: { id: m.id }, data: { leftAt: new Date() } });
      await tx.projectLog.create({
        data: {
          projectId: m.project.id,
          action: 'USCITA',
          actorId: userId,
          targetUserId: userId,
          roleId: m.roleId,
          reason: 'Account eliminato',
        },
      });
      if (m.roleId) await this.seats.recalculate(tx, m.roleId, { reopenIfFree: true, actorId: adminId });
      const team = await tx.projectMember.findMany({
        where: { projectId: m.project.id, leftAt: null },
        select: { userId: true },
      });
      for (const member of team) {
        await this.notifications.notify(
          {
            recipientId: member.userId,
            type: 'MEMBRO_USCITO',
            payload: {
              projectId: m.project.id,
              projectTitle: m.project.title,
              actorId: userId,
              actorName: `${DELETED_NAME.firstName} ${DELETED_NAME.lastName}`,
            },
          },
          tx,
        );
      }
    }
  }
}

/** Password casuale che nessuno conosce: con questo hash non si entra. */
const unusablePassword = () => argon2.hash(randomBytes(32).toString('base64url'));

/** Le notifiche già arrivate agli altri hanno il nome nel payload: si toglie anche da lì. */
async function forgetNameInNotifications(tx: Tx, userId: string): Promise<void> {
  const name = JSON.stringify(`${DELETED_NAME.firstName} ${DELETED_NAME.lastName}`);
  await tx.$executeRaw`UPDATE notifications SET payload = jsonb_set(payload, '{actorName}', ${name}::jsonb) WHERE payload->>'actorId' = ${userId} AND payload ? 'actorName'`;
  await tx.$executeRaw`UPDATE notifications SET payload = jsonb_set(payload, '{newOwnerName}', ${name}::jsonb) WHERE payload->>'newOwnerId' = ${userId} AND payload ? 'newOwnerName'`;
}
