import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditLogService } from '../audit/audit-log.service.js';
import { apiError } from '../common/api-error.js';
import { MailService } from '../mail/mail.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AccountDecisionDto, BulkApproveResultDto, PendingUserDto, PendingUsersDto } from './dto/approvals.dto.js';

const pendingSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  createdAt: true,
  emailVerifiedAt: true,
  studyPath: { select: { name: true } },
} satisfies Prisma.UserSelect;

type PendingRow = Prisma.UserGetPayload<{ select: typeof pendingSelect }>;

/** Dati che servono a decidere e ad avvisare l'utente. */
const decisionSelect = { id: true, email: true, firstName: true, lastName: true, status: true, emailVerifiedAt: true } satisfies Prisma.UserSelect;
type DecisionRow = Prisma.UserGetPayload<{ select: typeof decisionSelect }>;

/**
 * RF-02, approvazione degli account (AD2).
 * Si approva solo un account IN_ATTESA con l'email verificata; si può rifiutare anche prima della verifica.
 * Ogni decisione va nel log admin, crea la notifica e manda l'email di esito
 * (l'utente non può ancora entrare: l'email è il modo in cui lo scopre).
 */
@Injectable()
export class ApprovalsService {
  private readonly logger = new Logger(ApprovalsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
  ) {}

  /** Account in attesa, dal più vecchio: prima i verificati (approvabili), poi i non verificati. */
  async listPending(): Promise<PendingUsersDto> {
    const rows = await this.prisma.user.findMany({
      where: { status: 'IN_ATTESA' },
      select: pendingSelect,
      orderBy: { createdAt: 'asc' },
    });
    const users = rows.map(toPendingUser);
    return {
      verified: users.filter((u) => u.emailVerifiedAt !== null),
      unverified: users.filter((u) => u.emailVerifiedAt === null),
    };
  }

  /** Approva un account: diventa ATTIVO e può fare login. */
  async approve(adminId: string, userId: string): Promise<AccountDecisionDto> {
    const user = await this.prisma.$transaction(async (tx) => {
      const found = await tx.user.findUnique({ where: { id: userId }, select: decisionSelect });
      const problem = approvalProblem(found);
      if (problem) throw approvalError(problem);

      // Condizione sullo stato: se due admin approvano insieme, solo uno scrive log e notifica.
      const { count } = await tx.user.updateMany({
        where: { id: userId, status: 'IN_ATTESA', emailVerifiedAt: { not: null } },
        data: { status: 'ATTIVO', statusReason: null },
      });
      if (count === 0) throw approvalError('USER_NOT_PENDING');

      await this.recordDecision(tx, adminId, found!, 'ACCOUNT_APPROVATO');
      return found!;
    });

    await this.sendOutcome(user, 'ATTIVO');
    return { id: user.id, status: 'ATTIVO' };
  }

  /**
   * Approva più account insieme. Quelli che non si possono approvare (non trovati, non in attesa,
   * email non verificata) si saltano e si restituiscono con il motivo: gli altri vengono approvati lo stesso.
   */
  async bulkApprove(adminId: string, ids: string[]): Promise<BulkApproveResultDto> {
    const result: BulkApproveResultDto = { approved: [], skipped: [] };
    for (const id of new Set(ids)) {
      try {
        await this.approve(adminId, id);
        result.approved.push(id);
      } catch (err) {
        // Solo gli errori previsti (non trovato, non in attesa, non verificato); gli altri risalgono.
        const code = err instanceof HttpException ? (err.getResponse() as { code?: string }).code : undefined;
        if (!code) throw err;
        result.skipped.push({ id, code });
      }
    }
    return result;
  }

  /** Rifiuta un account in attesa (anche non verificato). Il motivo, se c'è, l'utente lo vede al login. */
  async reject(adminId: string, userId: string, reason?: string): Promise<AccountDecisionDto> {
    const user = await this.prisma.$transaction(async (tx) => {
      const found = await tx.user.findUnique({ where: { id: userId }, select: decisionSelect });
      if (!found) throw approvalError('USER_NOT_FOUND');
      if (found.status !== 'IN_ATTESA') throw approvalError('USER_NOT_PENDING');

      const { count } = await tx.user.updateMany({
        where: { id: userId, status: 'IN_ATTESA' },
        data: { status: 'RIFIUTATO', statusReason: reason ?? null },
      });
      if (count === 0) throw approvalError('USER_NOT_PENDING');

      // Un account rifiutato non deve avere sessioni aperte (non dovrebbe averne: per sicurezza).
      await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.recordDecision(tx, adminId, found, 'ACCOUNT_RIFIUTATO', reason);
      return found;
    });

    await this.sendOutcome(user, 'RIFIUTATO', reason);
    return { id: user.id, status: 'RIFIUTATO' };
  }

  private async recordDecision(
    tx: Prisma.TransactionClient,
    adminId: string,
    user: DecisionRow,
    action: 'ACCOUNT_APPROVATO' | 'ACCOUNT_RIFIUTATO',
    reason?: string,
  ) {
    await this.audit.record(
      {
        adminId,
        action,
        targetType: 'user',
        targetId: user.id,
        reason: reason ?? null,
        // Nome ed email: il log resta leggibile anche senza cercare l'utente.
        details: { email: user.email, name: `${user.firstName} ${user.lastName}` },
      },
      tx,
    );
    await this.notifications.notify(
      { recipientId: user.id, type: action, payload: reason ? { reason } : {} },
      tx,
    );
  }

  /** L'email parte dopo la transazione: se l'SMTP non risponde, la decisione resta valida. */
  private async sendOutcome(user: DecisionRow, status: 'ATTIVO' | 'RIFIUTATO', reason?: string) {
    try {
      if (status === 'ATTIVO') await this.mail.sendAccountApproved(user.email, user.firstName);
      else await this.mail.sendAccountRejected(user.email, user.firstName, reason);
    } catch (err) {
      this.logger.error(`Invio dell'email di esito non riuscito: ${(err as Error).message}`);
    }
  }
}

type ApprovalProblem = 'USER_NOT_FOUND' | 'USER_NOT_PENDING' | 'EMAIL_NOT_VERIFIED';

function approvalProblem(user: DecisionRow | null): ApprovalProblem | null {
  if (!user) return 'USER_NOT_FOUND';
  if (user.status !== 'IN_ATTESA') return 'USER_NOT_PENDING';
  if (!user.emailVerifiedAt) return 'EMAIL_NOT_VERIFIED';
  return null;
}

function approvalError(problem: ApprovalProblem) {
  switch (problem) {
    case 'USER_NOT_FOUND':
      return apiError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'Utente non trovato');
    case 'USER_NOT_PENDING':
      return apiError(HttpStatus.CONFLICT, 'USER_NOT_PENDING', "L'account non è in attesa di approvazione");
    case 'EMAIL_NOT_VERIFIED':
      return apiError(HttpStatus.CONFLICT, 'EMAIL_NOT_VERIFIED', "L'utente non ha ancora verificato l'email");
  }
}

function toPendingUser(row: PendingRow): PendingUserDto {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    domain: row.email.slice(row.email.lastIndexOf('@') + 1),
    studyPath: row.studyPath?.name ?? null,
    createdAt: row.createdAt.toISOString(),
    emailVerifiedAt: row.emailVerifiedAt?.toISOString() ?? null,
  };
}
