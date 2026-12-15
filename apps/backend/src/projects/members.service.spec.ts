import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { MembersService } from './members.service.js';
import { ProjectAccess } from './project-access.js';
import type { RoleSeatsService } from './role-seats.service.js';

const OWNER: AuthUser = { id: 'owner-1', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
const OTHER: AuthUser = { id: 'user-2', email: 'marco@studenti.itsincom.it', role: 'STUDENTE' };
const REASON = 'Non partecipa più agli incontri';

const project = (over: object = {}) => ({
  id: 'p1',
  ownerId: OWNER.id,
  title: 'App aule studio',
  status: 'APERTO',
  hiddenAt: null,
  deletedAt: null,
  ...over,
});

function setup() {
  const prisma = {
    project: { findUnique: vi.fn().mockResolvedValue(project()) },
    projectMember: {
      findFirst: vi.fn().mockResolvedValue({ id: 'm2', roleId: 'r1' }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    projectLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  const seats = { recalculate: vi.fn() };
  const notifications = { notify: vi.fn() };
  const members = new MembersService(
    prisma as unknown as PrismaService,
    new ProjectAccess(),
    seats as unknown as RoleSeatsService,
    notifications as unknown as NotificationsService,
  );
  return { prisma, seats, notifications, members };
}

async function failure(promise: Promise<unknown>): Promise<{ status: number; code: string }> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  const http = err as HttpException;
  return { status: http.getStatus(), code: (http.getResponse() as { code: string }).code };
}

describe('MembersService.remove (RF-12)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => (s = setup()));

  it('il proprietario rimuove un membro: esce dal team, log con il motivo, posto liberato, notifica', async () => {
    await s.members.remove(OWNER, 'p1', OTHER.id, REASON);

    expect(s.prisma.projectMember.findFirst).toHaveBeenCalledWith({
      where: { projectId: 'p1', userId: OTHER.id, leftAt: null },
      select: { id: true, roleId: true },
    });
    // `leftAt` solo se è ancora attivo: due rimozioni insieme non scrivono due volte.
    expect(s.prisma.projectMember.updateMany).toHaveBeenCalledWith({
      where: { id: 'm2', leftAt: null },
      data: { leftAt: expect.any(Date) },
    });
    expect(s.prisma.projectLog.create).toHaveBeenCalledWith({
      data: { projectId: 'p1', action: 'RIMOZIONE', actorId: OWNER.id, targetUserId: OTHER.id, roleId: 'r1', reason: REASON },
    });
    expect(s.seats.recalculate).toHaveBeenCalledWith(s.prisma, 'r1', { reopenIfFree: true, actorId: OWNER.id });
    expect(s.notifications.notify).toHaveBeenCalledWith(
      {
        recipientId: OTHER.id,
        type: 'MEMBRO_RIMOSSO',
        payload: { projectId: 'p1', projectTitle: 'App aule studio', actorId: OWNER.id, reason: REASON },
      },
      s.prisma,
    );
    expect(s.prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('membro senza ruolo (es. un ex proprietario): nessun posto da ricalcolare', async () => {
    s.prisma.projectMember.findFirst.mockResolvedValue({ id: 'm2', roleId: null });
    await s.members.remove(OWNER, 'p1', OTHER.id, REASON);
    expect(s.seats.recalculate).not.toHaveBeenCalled();
    expect(s.prisma.projectLog.create.mock.calls[0][0].data.roleId).toBeNull();
  });

  it('solo il proprietario: 403', async () => {
    expect(await failure(s.members.remove(OTHER, 'p1', 'user-3', REASON))).toEqual({ status: 403, code: 'FORBIDDEN' });
    expect(s.prisma.projectMember.updateMany).not.toHaveBeenCalled();
  });

  it('progetto concluso: sola lettura, 409', async () => {
    s.prisma.project.findUnique.mockResolvedValue(project({ status: 'CONCLUSO' }));
    expect(await failure(s.members.remove(OWNER, 'p1', OTHER.id, REASON))).toEqual({ status: 409, code: 'PROJECT_CONCLUDED' });
  });

  it('il proprietario non rimuove sé stesso: 409 (prima passa la proprietà)', async () => {
    expect(await failure(s.members.remove(OWNER, 'p1', OWNER.id, REASON))).toEqual({ status: 409, code: 'CANNOT_REMOVE_OWNER' });
    expect(s.prisma.projectMember.updateMany).not.toHaveBeenCalled();
  });

  it('non è un membro attivo (mai entrato o già uscito): 404', async () => {
    s.prisma.projectMember.findFirst.mockResolvedValue(null);
    expect(await failure(s.members.remove(OWNER, 'p1', OTHER.id, REASON))).toEqual({ status: 404, code: 'MEMBER_NOT_FOUND' });
  });

  it('uscito nel frattempo (nessuna riga aggiornata): 404 e niente log né notifica', async () => {
    s.prisma.projectMember.updateMany.mockResolvedValue({ count: 0 });
    expect(await failure(s.members.remove(OWNER, 'p1', OTHER.id, REASON))).toEqual({ status: 404, code: 'MEMBER_NOT_FOUND' });
    expect(s.prisma.projectLog.create).not.toHaveBeenCalled();
    expect(s.notifications.notify).not.toHaveBeenCalled();
  });

  it('progetto eliminato o inesistente: 404', async () => {
    s.prisma.project.findUnique.mockResolvedValue(project({ deletedAt: new Date() }));
    expect(await failure(s.members.remove(OWNER, 'p1', OTHER.id, REASON))).toEqual({ status: 404, code: 'PROJECT_NOT_FOUND' });
  });
});
