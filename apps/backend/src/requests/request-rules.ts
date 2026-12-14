import { HttpStatus } from '@nestjs/common';
import type { Prisma, RequestStatus } from '@prisma/client';
import { apiError } from '../common/api-error.js';

type Db = Prisma.TransactionClient;

/** Candidature e inviti scadono dopo 14 giorni (RF-10, RF-11). */
export const REQUEST_TTL_DAYS = 14;

export const expiresFrom = (now: Date) => new Date(now.getTime() + REQUEST_TTL_DAYS * 86400_000);

/**
 * Stato effettivo: una richiesta IN_ATTESA oltre la scadenza è già SCADUTA,
 * anche se il job orario non l'ha ancora registrata (e notificata).
 */
export function effectiveStatus(row: { status: RequestStatus; expiresAt: Date }, now: Date = new Date()): RequestStatus {
  return row.status === 'IN_ATTESA' && row.expiresAt.getTime() <= now.getTime() ? 'SCADUTA' : row.status;
}

/** Filtro Prisma per lo stato effettivo (stessa regola di `effectiveStatus`). */
export function statusWhere(status: RequestStatus | undefined, now: Date = new Date()) {
  if (!status) return {};
  if (status === 'IN_ATTESA') return { status, expiresAt: { gt: now } };
  if (status === 'SCADUTA') return { OR: [{ status }, { status: 'IN_ATTESA' as const, expiresAt: { lte: now } }] };
  return { status };
}

/**
 * Blocca la riga del ruolo fino alla fine della transazione: due accettazioni sull'ultimo posto
 * passano una alla volta, e la seconda vede il posto già occupato.
 */
export async function lockRole(db: Db, roleId: string): Promise<void> {
  await db.$queryRaw`SELECT id FROM project_roles WHERE id = ${roleId}::uuid FOR UPDATE`;
}

/** La richiesta deve essere ancora in attesa e non scaduta. */
export function assertPending(row: { status: RequestStatus; expiresAt: Date }): void {
  const status = effectiveStatus(row);
  if (status === 'SCADUTA') throw apiError(HttpStatus.CONFLICT, 'REQUEST_EXPIRED', 'La richiesta è scaduta');
  if (status !== 'IN_ATTESA') throw apiError(HttpStatus.CONFLICT, 'REQUEST_NOT_PENDING', 'La richiesta non è più in attesa');
}

export const applicationNotFound = () =>
  apiError(HttpStatus.NOT_FOUND, 'APPLICATION_NOT_FOUND', 'Candidatura non trovata');
export const invitationNotFound = () => apiError(HttpStatus.NOT_FOUND, 'INVITATION_NOT_FOUND', 'Invito non trovato');
export const roleClosed = () => apiError(HttpStatus.CONFLICT, 'ROLE_CLOSED', 'Il ruolo è chiuso');
export const roleFull = () => apiError(HttpStatus.CONFLICT, 'ROLE_FULL', 'I posti del ruolo sono tutti occupati');
export const alreadyMember = () => apiError(HttpStatus.CONFLICT, 'ALREADY_MEMBER', 'La persona fa già parte del team');

export const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;
