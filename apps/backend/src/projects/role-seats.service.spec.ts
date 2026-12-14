import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { RoleSeatsService } from './role-seats.service.js';

const OWNER = 'owner-1';
const PROJECT = { id: 'p1', title: 'App aule studio', status: 'APERTO' };

function setup() {
  const db = {
    projectRole: { findUniqueOrThrow: vi.fn(), update: vi.fn() },
    application: { findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn() },
    invitation: { findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn() },
  };
  const notifications = { notify: vi.fn() };
  const service = new RoleSeatsService(notifications as unknown as NotificationsService);
  return { db, notifications, service, tx: db as unknown as Parameters<RoleSeatsService['recalculate']>[0] };
}

const role = (over: object = {}) => ({
  id: 'r1',
  title: 'Programmatore',
  seats: 2,
  status: 'APERTO',
  project: PROJECT,
  _count: { members: 1 },
  ...over,
});

describe('RoleSeatsService · ricalcolo dei posti (RF-09)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('ultimo posto occupato: ruolo CHIUSO e richieste in attesa ANNULLATA', async () => {
    t.db.projectRole.findUniqueOrThrow.mockResolvedValue(role({ _count: { members: 2 } }));
    t.db.application.findMany.mockResolvedValue([{ id: 'a1', roleId: 'r1', applicantId: 'u1' }]);
    t.db.invitation.findMany.mockResolvedValue([{ id: 'i1', roleId: 'r1', inviterId: OWNER, inviteeId: 'u2' }]);

    const result = await t.service.recalculate(t.tx, 'r1', { actorId: OWNER });

    expect(result).toEqual({ status: 'CHIUSO', seatsTaken: 2 });
    expect(t.db.projectRole.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'CHIUSO' } });
    expect(t.db.application.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['a1'] } }, data: { status: 'ANNULLATA' } });
    expect(t.db.invitation.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['i1'] } }, data: { status: 'ANNULLATA' } });
    // Candidato e invitato avvisati; il proprietario (chi ha agito, anche autore dell'invito) no.
    const sent = t.notifications.notify.mock.calls.map(([n]) => [n.recipientId, n.type]);
    expect(sent).toEqual([
      ['u1', 'CANDIDATURA_ANNULLATA'],
      ['u2', 'INVITO_ANNULLATO'],
    ]);
    expect(t.notifications.notify.mock.calls[0][0].payload).toMatchObject({ roleId: 'r1', cause: 'ROLE_FULL' });
  });

  it('una sola notifica per persona e ruolo, anche con più inviti dello stesso autore', async () => {
    t.db.projectRole.findUniqueOrThrow.mockResolvedValue(role({ _count: { members: 2 } }));
    t.db.invitation.findMany.mockResolvedValue([
      { id: 'i1', roleId: 'r1', inviterId: 'member-x', inviteeId: 'u2' },
      { id: 'i2', roleId: 'r1', inviterId: 'member-x', inviteeId: 'u3' },
    ]);

    await t.service.recalculate(t.tx, 'r1', { actorId: OWNER });

    const toInviter = t.notifications.notify.mock.calls.filter(([n]) => n.recipientId === 'member-x');
    expect(toInviter).toHaveLength(1);
  });

  it('posti liberi e ruolo aperto: niente da fare', async () => {
    t.db.projectRole.findUniqueOrThrow.mockResolvedValue(role());
    expect(await t.service.recalculate(t.tx, 'r1')).toEqual({ status: 'APERTO', seatsTaken: 1 });
    expect(t.db.projectRole.update).not.toHaveBeenCalled();
    expect(t.db.application.findMany).not.toHaveBeenCalled();
  });

  it('un membro esce (reopenIfFree): il ruolo pieno torna APERTO', async () => {
    t.db.projectRole.findUniqueOrThrow.mockResolvedValue(role({ status: 'CHIUSO', _count: { members: 1 } }));
    expect(await t.service.recalculate(t.tx, 'r1', { reopenIfFree: true })).toEqual({ status: 'APERTO', seatsTaken: 1 });
    expect(t.db.projectRole.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'APERTO' } });
  });

  it('ruolo chiuso a mano dal proprietario: senza reopenIfFree resta CHIUSO', async () => {
    t.db.projectRole.findUniqueOrThrow.mockResolvedValue(role({ status: 'CHIUSO', _count: { members: 0 } }));
    expect((await t.service.recalculate(t.tx, 'r1')).status).toBe('CHIUSO');
    expect(t.db.projectRole.update).not.toHaveBeenCalled();
  });

  it('progetto CONCLUSO: non si riapre niente', async () => {
    t.db.projectRole.findUniqueOrThrow.mockResolvedValue(
      role({ status: 'CHIUSO', _count: { members: 0 }, project: { ...PROJECT, status: 'CONCLUSO' } }),
    );
    expect((await t.service.recalculate(t.tx, 'r1', { reopenIfFree: true })).status).toBe('CHIUSO');
  });

  it('cancelPending senza notify (progetto eliminato): restituisce le persone coinvolte', async () => {
    t.db.application.findMany.mockResolvedValue([{ id: 'a1', roleId: 'r1', applicantId: 'u1' }]);
    t.db.invitation.findMany.mockResolvedValue([{ id: 'i1', roleId: 'r1', inviterId: OWNER, inviteeId: 'u2' }]);

    const result = await t.service.cancelPending(
      t.tx,
      [{ id: 'r1', title: 'Programmatore', project: PROJECT }],
      'PROJECT_DELETED',
      { notify: false },
    );

    expect(result.affectedUserIds.sort()).toEqual(['u1', 'u2']);
    expect(t.notifications.notify).not.toHaveBeenCalled();
  });
});
