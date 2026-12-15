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
    project: { findUnique: vi.fn().mockResolvedValue(project()), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    projectMember: {
      findFirst: vi.fn().mockResolvedValue({ id: 'm2', roleId: 'r1' }),
      findMany: vi.fn().mockResolvedValue([{ userId: OWNER.id }, { userId: 'user-3' }]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    projectLog: { create: vi.fn() },
    user: { findUniqueOrThrow: vi.fn().mockResolvedValue({ firstName: 'Marco', lastName: 'Rossi' }) },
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

describe('MembersService.leave (RF-12)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => (s = setup()));
  const LEAVE_REASON = 'Ho troppi esami questo mese';

  it('un membro esce: leftAt, log USCITA con il motivo, posto liberato, avviso a tutti i membri attivi', async () => {
    await s.members.leave(OTHER, 'p1', LEAVE_REASON);

    expect(s.prisma.projectMember.updateMany).toHaveBeenCalledWith({
      where: { id: 'm2', leftAt: null },
      data: { leftAt: expect.any(Date) },
    });
    expect(s.prisma.projectLog.create).toHaveBeenCalledWith({
      data: { projectId: 'p1', action: 'USCITA', actorId: OTHER.id, targetUserId: OTHER.id, roleId: 'r1', reason: LEAVE_REASON },
    });
    expect(s.seats.recalculate).toHaveBeenCalledWith(s.prisma, 'r1', { reopenIfFree: true, actorId: OTHER.id });
    // Destinatari: i membri ancora attivi (dopo l'uscita), proprietario compreso.
    expect(s.prisma.projectMember.findMany).toHaveBeenCalledWith({
      where: { projectId: 'p1', leftAt: null },
      select: { userId: true },
    });
    const payload = { projectId: 'p1', projectTitle: 'App aule studio', actorId: OTHER.id, actorName: 'Marco Rossi', reason: LEAVE_REASON };
    expect(s.notifications.notify.mock.calls.map(([n]) => n)).toEqual([
      { recipientId: OWNER.id, type: 'MEMBRO_USCITO', payload },
      { recipientId: 'user-3', type: 'MEMBRO_USCITO', payload },
    ]);
  });

  it('chi esce non riceve la propria notifica', async () => {
    s.prisma.projectMember.findMany.mockResolvedValue([{ userId: OWNER.id }, { userId: OTHER.id }]);
    await s.members.leave(OTHER, 'p1', LEAVE_REASON);
    expect(s.notifications.notify.mock.calls.map(([n]) => n.recipientId)).toEqual([OWNER.id]);
  });

  it('il proprietario non può uscire: prima passa la proprietà (409)', async () => {
    expect(await failure(s.members.leave(OWNER, 'p1', LEAVE_REASON))).toEqual({ status: 409, code: 'CANNOT_REMOVE_OWNER' });
    expect(s.prisma.projectMember.updateMany).not.toHaveBeenCalled();
  });

  it('progetto concluso: 409', async () => {
    s.prisma.project.findUnique.mockResolvedValue(project({ status: 'CONCLUSO' }));
    expect(await failure(s.members.leave(OTHER, 'p1', LEAVE_REASON))).toEqual({ status: 409, code: 'PROJECT_CONCLUDED' });
  });

  it('non è nel team (o è già uscito): 404', async () => {
    s.prisma.projectMember.findFirst.mockResolvedValue(null);
    expect(await failure(s.members.leave(OTHER, 'p1', LEAVE_REASON))).toEqual({ status: 404, code: 'MEMBER_NOT_FOUND' });
    s.prisma.projectMember.findFirst.mockResolvedValue({ id: 'm2', roleId: 'r1' });
    s.prisma.projectMember.updateMany.mockResolvedValue({ count: 0 });
    expect(await failure(s.members.leave(OTHER, 'p1', LEAVE_REASON))).toEqual({ status: 404, code: 'MEMBER_NOT_FOUND' });
    expect(s.notifications.notify).not.toHaveBeenCalled();
  });

  it('progetto eliminato: 404', async () => {
    s.prisma.project.findUnique.mockResolvedValue(project({ deletedAt: new Date() }));
    expect(await failure(s.members.leave(OTHER, 'p1', LEAVE_REASON))).toEqual({ status: 404, code: 'PROJECT_NOT_FOUND' });
  });
});

describe('MembersService.transferOwnership (RF-12)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
    s.prisma.projectMember.findMany.mockResolvedValue([{ userId: OWNER.id }, { userId: OTHER.id }, { userId: 'user-3' }]);
  });
  const WHY = 'Da gennaio seguo un altro progetto';

  it('passa la proprietà a un membro attivo: nuovo proprietario, log, avviso a lui e agli altri membri', async () => {
    await s.members.transferOwnership(OWNER, 'p1', OTHER.id, WHY);

    expect(s.prisma.projectMember.findFirst).toHaveBeenCalledWith({
      where: { projectId: 'p1', userId: OTHER.id, leftAt: null },
      select: { id: true, roleId: true },
    });
    // Solo se il proprietario è ancora lui: due passaggi insieme non vanno a buon fine entrambi.
    expect(s.prisma.project.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', ownerId: OWNER.id },
      data: { ownerId: OTHER.id },
    });
    expect(s.prisma.projectLog.create).toHaveBeenCalledWith({
      data: { projectId: 'p1', action: 'PASSAGGIO_PROPRIETA', actorId: OWNER.id, targetUserId: OTHER.id, reason: WHY },
    });
    // Il vecchio proprietario resta nel team: nessuna uscita.
    expect(s.prisma.projectMember.updateMany).not.toHaveBeenCalled();
    const payload = { projectId: 'p1', projectTitle: 'App aule studio', actorId: OWNER.id, newOwnerId: OTHER.id, newOwnerName: 'Marco Rossi', reason: WHY };
    expect(s.notifications.notify.mock.calls.map(([n]) => n)).toEqual([
      { recipientId: OTHER.id, type: 'PROPRIETA_PASSATA', payload },
      { recipientId: 'user-3', type: 'PROPRIETA_PASSATA', payload },
    ]);
  });

  it('a sé stessi: 409', async () => {
    expect(await failure(s.members.transferOwnership(OWNER, 'p1', OWNER.id, WHY))).toEqual({ status: 409, code: 'ALREADY_OWNER' });
    expect(s.prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it('a chi non è un membro attivo: 404', async () => {
    s.prisma.projectMember.findFirst.mockResolvedValue(null);
    expect(await failure(s.members.transferOwnership(OWNER, 'p1', 'user-9', WHY))).toEqual({ status: 404, code: 'MEMBER_NOT_FOUND' });
    expect(s.prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it('solo il proprietario (403); non a progetto concluso (409)', async () => {
    expect(await failure(s.members.transferOwnership(OTHER, 'p1', 'user-3', WHY))).toEqual({ status: 403, code: 'FORBIDDEN' });
    s.prisma.project.findUnique.mockResolvedValue(project({ status: 'CONCLUSO' }));
    expect(await failure(s.members.transferOwnership(OWNER, 'p1', OTHER.id, WHY))).toEqual({ status: 409, code: 'PROJECT_CONCLUDED' });
  });

  it('la proprietà è già passata nel frattempo: 403, niente log né notifiche', async () => {
    s.prisma.project.updateMany.mockResolvedValue({ count: 0 });
    expect(await failure(s.members.transferOwnership(OWNER, 'p1', OTHER.id, WHY))).toEqual({ status: 403, code: 'FORBIDDEN' });
    expect(s.prisma.projectLog.create).not.toHaveBeenCalled();
    expect(s.notifications.notify).not.toHaveBeenCalled();
  });
});

describe('MembersService.list (RF-12)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => (s = setup()));

  const chip = (id: string, firstName: string) => ({
    id,
    firstName,
    lastName: 'Rossi',
    role: 'STUDENTE',
    availability: 'DISPONIBILE',
    availableUntil: null,
    avatarPath: null,
    profileHiddenAt: null,
  });
  const row = (userId: string, firstName: string, over: object = {}) => ({
    userId,
    roleId: 'r1',
    joinedAt: new Date('2026-12-01T10:00:00Z'),
    leftAt: null,
    user: chip(userId, firstName),
    role: { title: 'Sviluppatore backend' },
    ...over,
  });

  it('membri attivi ed ex membri con il ruolo avuto e le date; il proprietario segnato', async () => {
    s.prisma.projectMember.findMany.mockResolvedValue([
      row(OWNER.id, 'Giulia', { roleId: null, role: null }),
      row(OTHER.id, 'Marco'),
      row('user-3', 'Elena', { leftAt: new Date('2026-12-10T09:00:00Z') }),
    ]);

    const res = await s.members.list(OTHER, 'p1');

    expect(s.prisma.projectMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { projectId: 'p1' }, orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }] }),
    );
    expect(res.active.map((m) => [m.user.firstName, m.roleTitle, m.isOwner, m.leftAt])).toEqual([
      ['Giulia', null, true, null],
      ['Marco', 'Sviluppatore backend', false, null],
    ]);
    expect(res.past).toEqual([
      {
        user: expect.objectContaining({ id: 'user-3', firstName: 'Elena' }),
        roleId: 'r1',
        roleTitle: 'Sviluppatore backend',
        isOwner: false,
        joinedAt: '2026-12-01T10:00:00.000Z',
        leftAt: '2026-12-10T09:00:00.000Z',
      },
    ]);
  });

  it('progetto che chi guarda non può vedere (eliminato o nascosto): 404', async () => {
    s.prisma.project.findUnique.mockResolvedValue(project({ hiddenAt: new Date() }));
    expect(await failure(s.members.list(OTHER, 'p1'))).toEqual({ status: 404, code: 'PROJECT_NOT_FOUND' });
  });
});
