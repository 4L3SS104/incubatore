import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma, UserRole } from '@prisma/client';
import { AuditLogService } from '../audit/audit-log.service.js';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { avatarUrl } from '../profile/user-chip.js';
import type { AdminUserDto, AdminUsersPageDto, AdminUsersQueryDto } from './dto/management.dto.js';

export const DEFAULT_PAGE_SIZE = 20;

export const adminUserSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  status: true,
  statusReason: true,
  avatarPath: true,
  profileHiddenAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type AdminUserRow = Prisma.UserGetPayload<{ select: typeof adminUserSelect }>;
type Tx = Prisma.TransactionClient;

/**
 * RF-03, gestione degli utenti (AD3): lista con filtri e paginazione lato server,
 * cambio di ruolo, sospensione e riattivazione.
 *
 * Regole garantite qui (non solo dai pulsanti): un admin non agisce su sé stesso, e resta sempre
 * almeno un admin attivo. Le righe degli admin attivi si bloccano nella transazione, così due admin
 * che si declassano a vicenda nello stesso momento non lasciano l'app senza admin.
 */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  async list(query: AdminUsersQueryDto): Promise<AdminUsersPageDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = usersWhere(query);
    const [rows, total, activeAdmins] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: adminUserSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.count({ where: { role: 'ADMIN', status: 'ATTIVO' } }),
    ]);
    return { items: rows.map(toAdminUser), total, page, pageSize, activeAdmins };
  }

  /**
   * Cambia il ruolo (Studente ↔ Docente ↔ Admin). Docente = stessi permessi dello Studente.
   * Chi diventa admin non partecipa più ai progetti: le sue candidature e gli inviti ricevuti in attesa si annullano.
   */
  async changeRole(adminId: string, userId: string, role: UserRole): Promise<AdminUserDto> {
    return this.prisma.$transaction(async (tx) => {
      if (userId === adminId) throw selfError();
      await lockActiveAdmins(tx);
      await assertStillAdmin(tx, adminId);
      const user = await findUser(tx, userId);
      if (user.status === 'ELIMINATO') throw apiError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'Utente non trovato');
      if (user.role === role) return toAdminUser(user);
      if (user.role === 'ADMIN' && user.status === 'ATTIVO') await assertNotLastAdmin(tx);

      const updated = await tx.user.update({ where: { id: userId }, data: { role }, select: adminUserSelect });
      if (role === 'ADMIN') await cancelPendingRequests(tx, userId);
      await this.audit.record(
        {
          adminId,
          action: 'RUOLO_CAMBIATO',
          targetType: 'user',
          targetId: userId,
          details: { ...who(user), from: user.role, to: role },
        },
        tx,
      );
      return toAdminUser(updated);
    });
  }

  /**
   * Sospende un account attivo, con motivazione: sessioni chiuse subito (refresh token revocati;
   * l'access token smette di valere alla richiesta dopo, perché la guard legge lo stato dal DB),
   * login bloccato con il motivo, candidature e inviti ricevuti in attesa annullati.
   */
  async suspend(adminId: string, userId: string, reason: string): Promise<AdminUserDto> {
    return this.prisma.$transaction(async (tx) => {
      if (userId === adminId) throw selfError();
      await lockActiveAdmins(tx);
      await assertStillAdmin(tx, adminId);
      const user = await findUser(tx, userId);
      if (user.status !== 'ATTIVO') {
        throw apiError(HttpStatus.CONFLICT, 'USER_NOT_ACTIVE', 'Si può sospendere solo un account attivo');
      }
      if (user.role === 'ADMIN') await assertNotLastAdmin(tx);

      const { count } = await tx.user.updateMany({
        where: { id: userId, status: 'ATTIVO' },
        data: { status: 'SOSPESO', statusReason: reason },
      });
      if (count === 0) throw apiError(HttpStatus.CONFLICT, 'USER_NOT_ACTIVE', 'Si può sospendere solo un account attivo');
      await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await cancelPendingRequests(tx, userId);
      await this.audit.record(
        { adminId, action: 'ACCOUNT_SOSPESO', targetType: 'user', targetId: userId, reason, details: who(user) },
        tx,
      );
      return toAdminUser({ ...user, status: 'SOSPESO', statusReason: reason });
    });
  }

  /** Riattiva un account sospeso: può di nuovo fare login. Le richieste annullate non tornano. */
  async reactivate(adminId: string, userId: string): Promise<AdminUserDto> {
    return this.prisma.$transaction(async (tx) => {
      if (userId === adminId) throw selfError();
      const user = await findUser(tx, userId);
      const { count } = await tx.user.updateMany({
        where: { id: userId, status: 'SOSPESO' },
        data: { status: 'ATTIVO', statusReason: null },
      });
      if (count === 0) {
        throw apiError(HttpStatus.CONFLICT, 'USER_NOT_SUSPENDED', "L'account non è sospeso");
      }
      await this.audit.record(
        { adminId, action: 'ACCOUNT_RIATTIVATO', targetType: 'user', targetId: userId, details: who(user) },
        tx,
      );
      return toAdminUser({ ...user, status: 'ATTIVO', statusReason: null });
    });
  }
}

/** Filtri della lista: ruolo, stato e testo. Ogni parola del testo deve stare in nome, cognome o email. */
export function usersWhere(query: Pick<AdminUsersQueryDto, 'role' | 'status' | 'q'>): Prisma.UserWhereInput {
  const words = (query.q ?? '').split(/\s+/).filter(Boolean).slice(0, 5);
  return {
    ...(query.role ? { role: query.role } : {}),
    // Gli account eliminati si vedono solo scegliendo quello stato.
    status: query.status ?? { not: 'ELIMINATO' },
    ...(words.length > 0
      ? {
          AND: words.map((word) => ({
            OR: [
              { firstName: { contains: word, mode: 'insensitive' as const } },
              { lastName: { contains: word, mode: 'insensitive' as const } },
              { email: { contains: word, mode: 'insensitive' as const } },
            ],
          })),
        }
      : {}),
  };
}

/** Blocca le righe degli admin attivi fino alla fine della transazione. */
export async function lockActiveAdmins(tx: Tx) {
  await tx.$queryRaw`SELECT id FROM users WHERE role = 'ADMIN' AND status = 'ATTIVO' FOR UPDATE`;
}

/** Chi fa l'azione è ancora admin attivo (un altro admin potrebbe averlo appena declassato). */
export async function assertStillAdmin(tx: Tx, adminId: string) {
  const admin = await tx.user.findUnique({ where: { id: adminId }, select: { role: true, status: true } });
  if (admin?.role !== 'ADMIN' || admin.status !== 'ATTIVO') {
    throw apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Solo admin');
  }
}

export async function assertNotLastAdmin(tx: Tx) {
  const activeAdmins = await tx.user.count({ where: { role: 'ADMIN', status: 'ATTIVO' } });
  if (activeAdmins <= 1) {
    throw apiError(HttpStatus.CONFLICT, 'LAST_ADMIN', 'Deve restare almeno un admin attivo');
  }
}

export async function findUser(tx: Tx, userId: string): Promise<AdminUserRow> {
  const user = await tx.user.findUnique({ where: { id: userId }, select: adminUserSelect });
  if (!user) throw apiError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'Utente non trovato');
  return user;
}

/** Candidature inviate e inviti ricevuti ancora in attesa → ANNULLATA, senza notifiche. */
export async function cancelPendingRequests(tx: Tx, userId: string) {
  await tx.application.updateMany({ where: { applicantId: userId, status: 'IN_ATTESA' }, data: { status: 'ANNULLATA' } });
  await tx.invitation.updateMany({ where: { inviteeId: userId, status: 'IN_ATTESA' }, data: { status: 'ANNULLATA' } });
}

export function selfError() {
  return apiError(HttpStatus.CONFLICT, 'CANNOT_TARGET_SELF', 'Un admin non può fare questa azione sul proprio account');
}

/** Nome ed email nel log: resta leggibile anche senza cercare l'utente. */
export const who = (user: Pick<AdminUserRow, 'email' | 'firstName' | 'lastName'>) => ({
  email: user.email,
  name: `${user.firstName} ${user.lastName}`,
});

export function toAdminUser(row: AdminUserRow): AdminUserDto {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    role: row.role,
    status: row.status,
    statusReason: row.statusReason,
    avatarUrl: avatarUrl(row),
    createdAt: row.createdAt.toISOString(),
  };
}
