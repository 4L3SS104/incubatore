import { HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ProjectAccess } from '../projects/project-access.js';
import type { RoleSeatsService } from '../projects/role-seats.service.js';
import { ApplicationsService } from './applications.service.js';
import { InvitationsService } from './invitations.service.js';
import { MembershipService } from './membership.service.js';
import { RequestExpiryService } from './request-expiry.service.js';
import { effectiveStatus, expiresFrom, REQUEST_TTL_DAYS, statusWhere } from './request-rules.js';

const GIULIA: AuthUser = { id: 'giulia', email: 'g@studenti.itsincom.it', role: 'STUDENTE' };
const OWNER: AuthUser = { id: 'owner', email: 'o@itsincom.it', role: 'DOCENTE' };
const MARCO: AuthUser = { id: 'marco', email: 'm@studenti.itsincom.it', role: 'STUDENTE' };

const project = (over: object = {}) => ({
  id: 'p1',
  title: 'App aule studio',
  status: 'APERTO',
  ownerId: 'owner',
  deletedAt: null,
  hiddenAt: null,
  ...over,
});
const role = (over: object = {}) => ({
  id: 'r1',
  title: 'Frontend',
  seats: 2,
  status: 'APERTO',
  projectId: 'p1',
  project: project(),
  _count: { members: 1 },
  ...over,
});
const future = () => new Date(Date.now() + 86400_000);
const chip = (id: string) => ({
  id,
  firstName: 'Giulia',
  lastName: 'Bianchi',
  role: 'STUDENTE',
  availability: 'DISPONIBILE',
  availableUntil: null,
  avatarPath: null,
  profileHiddenAt: null,
});
const detailRow = {
  id: 'a1',
  status: 'IN_ATTESA',
  message: 'Ciao',
  responseMessage: null,
  createdAt: new Date(),
  expiresAt: future(),
  respondedAt: null,
  applicant: { ...chip('giulia'), skills: [] },
  inviter: chip('owner'),
  invitee: chip('marco'),
  role: { id: 'r1', title: 'Frontend', project: project({ imagePath: null }), skills: [] },
};

function setup() {
  const prisma = {
    projectRole: { findUnique: vi.fn().mockResolvedValue(role()) },
    projectMember: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn() },
    projectLog: { create: vi.fn() },
    project: { findUnique: vi.fn().mockResolvedValue(project()), findMany: vi.fn() },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'marco',
        role: 'STUDENTE',
        status: 'ATTIVO',
        availability: 'DISPONIBILE',
        availableUntil: null,
        firstName: 'Marco',
        lastName: 'Rossi',
      }),
    },
    application: {
      create: vi.fn().mockResolvedValue({ id: 'a1', applicant: { firstName: 'Giulia', lastName: 'Bianchi' } }),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn().mockResolvedValue(detailRow),
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      count: vi.fn().mockResolvedValue(0),
    },
    invitation: {
      create: vi.fn().mockResolvedValue({ id: 'i1', inviter: { firstName: 'Laura', lastName: 'Verdi' } }),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ ...detailRow, id: 'i1', message: null }),
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      count: vi.fn().mockResolvedValue(0),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  const notifications = { notify: vi.fn() };
  const seats = { recalculate: vi.fn().mockResolvedValue({ status: 'APERTO', seatsTaken: 2 }) };
  const db = prisma as unknown as PrismaService;
  const membership = new MembershipService(seats as unknown as RoleSeatsService);
  const notif = notifications as unknown as NotificationsService;
  return {
    prisma,
    notifications,
    seats,
    applications: new ApplicationsService(db, new ProjectAccess(), membership, notif),
    invitations: new InvitationsService(db, membership, notif),
    expiry: new RequestExpiryService(db, notif),
  };
}

async function code(promise: Promise<unknown>): Promise<string> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  return ((err as HttpException).getResponse() as { code: string }).code;
}

const notified = (t: ReturnType<typeof setup>) =>
  t.notifications.notify.mock.calls.map(([n]) => `${n.type}→${n.recipientId}`);

describe('regole comuni delle richieste', () => {
  it('scadenza a 14 giorni', () => {
    const now = new Date('2026-12-14T10:00:00Z');
    expect(REQUEST_TTL_DAYS).toBe(14);
    expect(expiresFrom(now).toISOString()).toBe('2026-12-28T10:00:00.000Z');
  });

  it('in attesa oltre la scadenza = SCADUTA anche prima del job', () => {
    const now = new Date('2026-12-14T10:00:00Z');
    expect(effectiveStatus({ status: 'IN_ATTESA', expiresAt: new Date('2026-12-14T09:00:00Z') }, now)).toBe('SCADUTA');
    expect(effectiveStatus({ status: 'IN_ATTESA', expiresAt: new Date('2026-12-15T09:00:00Z') }, now)).toBe('IN_ATTESA');
    expect(effectiveStatus({ status: 'RIFIUTATA', expiresAt: new Date('2020-01-01') }, now)).toBe('RIFIUTATA');
    expect(statusWhere('IN_ATTESA', now)).toEqual({ status: 'IN_ATTESA', expiresAt: { gt: now } });
  });
});

describe('ApplicationsService · candidature (RF-10)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('candidatura: scadenza a 14 giorni e notifica CANDIDATURA_RICEVUTA al proprietario', async () => {
    await t.applications.apply(GIULIA, 'r1', 'Ciao');
    const data = t.prisma.application.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ roleId: 'r1', applicantId: 'giulia', message: 'Ciao' });
    expect(data.expiresAt.getTime() - Date.now()).toBeGreaterThan(13.9 * 86400_000);
    expect(notified(t)).toEqual(['CANDIDATURA_RICEVUTA→owner']);
    expect(t.notifications.notify.mock.calls[0][0].payload).toMatchObject({ actorName: 'Giulia Bianchi', roleTitle: 'Frontend' });
  });

  it('doppia candidatura in attesa: 409 ALREADY_APPLIED (indice unico parziale)', async () => {
    t.prisma.application.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }),
    );
    expect(await code(t.applications.apply(GIULIA, 'r1', 'Ciao'))).toBe('ALREADY_APPLIED');
  });

  it('ruolo pieno, chiuso o progetto concluso: niente candidatura', async () => {
    t.prisma.projectRole.findUnique.mockResolvedValue(role({ _count: { members: 2 } }));
    expect(await code(t.applications.apply(GIULIA, 'r1', 'Ciao'))).toBe('ROLE_FULL');
    t.prisma.projectRole.findUnique.mockResolvedValue(role({ status: 'CHIUSO' }));
    expect(await code(t.applications.apply(GIULIA, 'r1', 'Ciao'))).toBe('ROLE_CLOSED');
    t.prisma.projectRole.findUnique.mockResolvedValue(role({ project: project({ status: 'CONCLUSO' }) }));
    expect(await code(t.applications.apply(GIULIA, 'r1', 'Ciao'))).toBe('PROJECT_CONCLUDED');
  });

  it('chi è già nel team (o il proprietario) non si candida; progetto nascosto: 404', async () => {
    t.prisma.projectMember.findFirst.mockResolvedValue({ id: 'm1' });
    expect(await code(t.applications.apply(GIULIA, 'r1', 'Ciao'))).toBe('ALREADY_MEMBER');
    t.prisma.projectMember.findFirst.mockResolvedValue(null);
    expect(await code(t.applications.apply(OWNER, 'r1', 'Ciao'))).toBe('ALREADY_MEMBER');
    t.prisma.projectRole.findUnique.mockResolvedValue(role({ project: project({ hiddenAt: new Date() }) }));
    expect(await code(t.applications.apply(GIULIA, 'r1', 'Ciao'))).toBe('ROLE_NOT_FOUND');
  });

  const pendingApp = (over: object = {}) => ({
    roleId: 'r1',
    applicantId: 'giulia',
    status: 'IN_ATTESA',
    expiresAt: future(),
    role: { id: 'r1', title: 'Frontend', project: project() },
    ...over,
  });

  it('accettazione: ingresso nel team, log INGRESSO, ricalcolo posti, notifica al candidato', async () => {
    t.prisma.application.findUnique.mockResolvedValue(pendingApp());
    await t.applications.accept(OWNER, 'a1', 'Benvenuta');
    expect(t.prisma.application.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 'a1', status: 'IN_ATTESA' },
      data: { status: 'ACCETTATA', responseMessage: 'Benvenuta' },
    });
    expect(t.prisma.projectMember.create).toHaveBeenCalledWith({ data: { projectId: 'p1', userId: 'giulia', roleId: 'r1' } });
    expect(t.prisma.projectLog.create.mock.calls[0][0].data).toMatchObject({ action: 'INGRESSO', actorId: 'owner', targetUserId: 'giulia' });
    expect(t.seats.recalculate).toHaveBeenCalledWith(t.prisma, 'r1', { actorId: 'owner' });
    expect(notified(t)).toEqual(['CANDIDATURA_ACCETTATA→giulia']);
  });

  it('accettazione concorrente sull’ultimo posto: ruolo bloccato prima di contare, la seconda trova ROLE_FULL', async () => {
    t.prisma.application.findUnique.mockResolvedValue(pendingApp());
    const order: string[] = [];
    t.prisma.$queryRaw.mockImplementation(() => order.push('lock'));
    t.prisma.projectRole.findUnique.mockImplementation(() => {
      order.push('count');
      // la prima accettazione ha già preso l'ultimo posto
      return role({ _count: { members: 2 } });
    });
    expect(await code(t.applications.accept(OWNER, 'a1', null))).toBe('ROLE_FULL');
    expect(order[0]).toBe('lock');
    expect(order).toContain('count');
    // il ruolo si blocca prima di cambiare lo stato della candidatura
    expect(t.prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(t.prisma.application.updateMany.mock.invocationCallOrder[0]);
    expect(t.prisma.projectMember.create).not.toHaveBeenCalled();
  });

  it('solo il proprietario risponde: il candidato 403, un membro qualsiasi 404', async () => {
    t.prisma.application.findUnique.mockResolvedValue(pendingApp());
    expect(await code(t.applications.accept(GIULIA, 'a1', null))).toBe('FORBIDDEN');
    expect(await code(t.applications.reject(MARCO, 'a1', null))).toBe('APPLICATION_NOT_FOUND');
  });

  it('richiesta scaduta o già gestita: 409', async () => {
    t.prisma.application.findUnique.mockResolvedValue(pendingApp({ expiresAt: new Date(Date.now() - 1000) }));
    expect(await code(t.applications.accept(OWNER, 'a1', null))).toBe('REQUEST_EXPIRED');
    t.prisma.application.findUnique.mockResolvedValue(pendingApp({ status: 'RITIRATA' }));
    expect(await code(t.applications.reject(OWNER, 'a1', null))).toBe('REQUEST_NOT_PENDING');
  });

  it('rifiuto con messaggio e notifica; ritiro solo del candidato', async () => {
    t.prisma.application.findUnique.mockResolvedValue(pendingApp());
    await t.applications.reject(OWNER, 'a1', 'Posti già coperti');
    expect(notified(t)).toEqual(['CANDIDATURA_RIFIUTATA→giulia']);
    expect(await code(t.applications.withdraw(MARCO, 'a1'))).toBe('APPLICATION_NOT_FOUND');
    await t.applications.withdraw(GIULIA, 'a1');
    expect(t.prisma.application.updateMany.mock.calls.at(-1)![0].data).toMatchObject({ status: 'RITIRATA' });
  });

  it('i membri non vedono le candidature ricevute del progetto', async () => {
    expect(await code(t.applications.forProject(MARCO, 'p1'))).toBe('FORBIDDEN');
  });
});

describe('InvitationsService · inviti (RF-11)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('invito: notifica INVITO_RICEVUTO; persona non disponibile = avviso, l’invito parte', async () => {
    t.prisma.user.findUnique.mockResolvedValue({
      id: 'marco',
      role: 'STUDENTE',
      status: 'ATTIVO',
      availability: 'NON_DISPONIBILE',
      availableUntil: null,
    });
    t.prisma.invitation.count.mockResolvedValue(1);
    const res = await t.invitations.invite(OWNER, 'r1', 'marco', null);
    expect(t.prisma.invitation.create).toHaveBeenCalled();
    expect(res.warnings).toEqual(['NON_DISPONIBILE', 'ALREADY_INVITED_TO_PROJECT']);
    expect(notified(t)).toEqual(['INVITO_RICEVUTO→marco']);
  });

  it('invito doppio sullo stesso ruolo: 409 ALREADY_INVITED', async () => {
    t.prisma.invitation.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }),
    );
    expect(await code(t.invitations.invite(OWNER, 'r1', 'marco', null))).toBe('ALREADY_INVITED');
  });

  it('invito a un membro: 409; a sé stessi o all’admin: 400; non proprietario: 403', async () => {
    t.prisma.projectMember.findFirst.mockResolvedValue({ id: 'm1' });
    expect(await code(t.invitations.invite(OWNER, 'r1', 'marco', null))).toBe('ALREADY_MEMBER');
    t.prisma.user.findUnique.mockResolvedValue({ id: 'owner', role: 'DOCENTE', status: 'ATTIVO' });
    expect(await code(t.invitations.invite(OWNER, 'r1', 'owner', null))).toBe('USER_NOT_INVITABLE');
    t.prisma.user.findUnique.mockResolvedValue({ id: 'adm', role: 'ADMIN', status: 'ATTIVO' });
    expect(await code(t.invitations.invite(OWNER, 'r1', 'adm', null))).toBe('USER_NOT_INVITABLE');
    expect(await code(t.invitations.invite(GIULIA, 'r1', 'marco', null))).toBe('FORBIDDEN');
  });

  const pendingInv = (over: object = {}) => ({
    roleId: 'r1',
    inviterId: 'owner',
    inviteeId: 'marco',
    status: 'IN_ATTESA',
    expiresAt: future(),
    invitee: { firstName: 'Marco', lastName: 'Rossi' },
    role: { id: 'r1', title: 'Frontend', project: project() },
    ...over,
  });

  it('solo l’invitato può accettare: chi ha invitato 403, gli altri 404', async () => {
    t.prisma.invitation.findUnique.mockResolvedValue(pendingInv());
    expect(await code(t.invitations.accept(OWNER, 'i1', null))).toBe('FORBIDDEN');
    expect(await code(t.invitations.accept(GIULIA, 'i1', null))).toBe('INVITATION_NOT_FOUND');
  });

  it('accettazione: membro del team, posti ricalcolati, notifica a chi ha invitato', async () => {
    t.prisma.invitation.findUnique.mockResolvedValue(pendingInv());
    await t.invitations.accept(MARCO, 'i1', null);
    expect(t.prisma.projectMember.create).toHaveBeenCalledWith({ data: { projectId: 'p1', userId: 'marco', roleId: 'r1' } });
    expect(t.seats.recalculate).toHaveBeenCalledWith(t.prisma, 'r1', { actorId: 'marco' });
    expect(notified(t)).toEqual(['INVITO_ACCETTATO→owner']);
  });

  it('il proprietario ritira; l’invitato no', async () => {
    t.prisma.invitation.findUnique.mockResolvedValue(pendingInv());
    expect(await code(t.invitations.withdraw(MARCO, 'i1'))).toBe('INVITATION_NOT_FOUND');
    await t.invitations.withdraw(OWNER, 'i1');
    expect(t.prisma.invitation.updateMany.mock.calls.at(-1)![0].data).toMatchObject({ status: 'RITIRATA' });
  });
});

describe('RequestExpiryService · scadenza', () => {
  it('scadute: CANDIDATURA_SCADUTA al candidato, INVITO_SCADUTO a invitato e a chi ha invitato', async () => {
    const t = setup();
    const roleRef = { id: 'r1', title: 'Frontend', project: { id: 'p1', title: 'App' } };
    t.prisma.application.findMany.mockResolvedValue([{ id: 'a1', applicantId: 'giulia', role: roleRef }]);
    t.prisma.invitation.findMany.mockResolvedValue([{ id: 'i1', inviteeId: 'marco', inviterId: 'owner', role: roleRef }]);
    expect(await t.expiry.expire()).toEqual({ applications: 1, invitations: 1 });
    expect(t.prisma.application.updateMany.mock.calls[0][0].data).toEqual({ status: 'SCADUTA' });
    expect(notified(t)).toEqual(['CANDIDATURA_SCADUTA→giulia', 'INVITO_SCADUTO→marco', 'INVITO_SCADUTO→owner']);
  });

  it('già gestita nel frattempo: nessuna notifica', async () => {
    const t = setup();
    t.prisma.application.findMany.mockResolvedValue([{ id: 'a1', applicantId: 'giulia', role: {} }]);
    t.prisma.application.updateMany.mockResolvedValue({ count: 0 });
    expect(await t.expiry.expire()).toEqual({ applications: 0, invitations: 0 });
    expect(t.notifications.notify).not.toHaveBeenCalled();
  });
});
