import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { StorageService } from '../storage/storage.service.js';
import { ProjectAccess } from './project-access.js';
import { ProjectRolesService } from './project-roles.service.js';
import type { ProjectViewService } from './project-view.service.js';
import { ProjectsService } from './projects.service.js';
import type { RoleSeatsService } from './role-seats.service.js';

const OWNER: AuthUser = { id: 'owner-1', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
const OTHER: AuthUser = { id: 'user-2', email: 'marco@studenti.itsincom.it', role: 'STUDENTE' };
const ADMIN: AuthUser = { id: 'admin-1', email: 'admin@itsincom.it', role: 'ADMIN' };

const project = (over: object = {}) => ({
  id: 'p1',
  ownerId: OWNER.id,
  title: 'App aule studio',
  description: 'Prenotare le aule',
  imagePath: null,
  status: 'IDEA',
  hiddenAt: null,
  deletedAt: null,
  ...over,
});

function setup() {
  const prisma = {
    project: { findUnique: vi.fn().mockResolvedValue(project()), create: vi.fn(), update: vi.fn() },
    projectRole: {
      create: vi.fn(),
      count: vi.fn().mockResolvedValue(1),
      findFirst: vi.fn(),
      findMany: vi.fn().mockResolvedValue([{ id: 'r1', title: 'Programmatore' }]),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    projectMember: { findMany: vi.fn().mockResolvedValue([]) },
    projectLog: { create: vi.fn() },
    skill: { count: vi.fn() },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  const seats = {
    recalculate: vi.fn(),
    cancelPending: vi.fn().mockResolvedValue({ affectedUserIds: [] }),
  };
  const view = { detail: vi.fn().mockResolvedValue({ id: 'p1' }) };
  const notifications = { notify: vi.fn() };
  const storage = { save: vi.fn(), remove: vi.fn(), read: vi.fn() };
  const access = new ProjectAccess();
  const projects = new ProjectsService(
    prisma as unknown as PrismaService,
    access,
    seats as unknown as RoleSeatsService,
    view as unknown as ProjectViewService,
    notifications as unknown as NotificationsService,
    storage as unknown as StorageService,
  );
  const roles = new ProjectRolesService(
    prisma as unknown as PrismaService,
    access,
    seats as unknown as RoleSeatsService,
    view as unknown as ProjectViewService,
  );
  return { prisma, seats, view, notifications, storage, projects, roles };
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

const newProject = {
  title: 'App aule studio',
  description: 'Prenotare le aule',
  roles: [
    { title: 'Backend', seats: 1, skills: [{ skillId: 's-nest', minLevel: 'BASE' as const }] },
    { title: 'Designer', seats: 2, skills: [] },
  ],
};

describe('ProjectsService · creazione (RF-08)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
    t.prisma.project.create.mockResolvedValue({ id: 'p1' });
    t.prisma.skill.count.mockResolvedValue(1);
  });

  it("l'admin non può creare progetti: 403", async () => {
    expect(await failure(t.projects.create(ADMIN, newProject))).toEqual({ status: 403, code: 'FORBIDDEN' });
    expect(t.prisma.project.create).not.toHaveBeenCalled();
  });

  it('chi crea è proprietario e membro; i ruoli si creano nell’ordine del form', async () => {
    await t.projects.create(OWNER, newProject);

    expect(t.prisma.project.create.mock.calls[0][0].data).toMatchObject({
      ownerId: OWNER.id,
      members: { create: { userId: OWNER.id } },
    });
    const created = t.prisma.projectRole.create.mock.calls.map(([arg]) => arg.data);
    expect(created.map((r) => r.title)).toEqual(['Backend', 'Designer']);
    expect(created[1].createdAt.getTime()).toBeGreaterThan(created[0].createdAt.getTime());
    expect(created[0].skills).toEqual({ create: [{ skillId: 's-nest', minLevel: 'BASE' }] });
  });

  it('competenza non nel catalogo (o disattivata): 400 SKILL_NOT_AVAILABLE', async () => {
    t.prisma.skill.count.mockResolvedValue(0);
    expect(await failure(t.projects.create(OWNER, newProject))).toEqual({ status: 400, code: 'SKILL_NOT_AVAILABLE' });
  });
});

describe('ProjectsService · permessi e sola lettura', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('chi non è proprietario non modifica: 403', async () => {
    expect(await failure(t.projects.update(OTHER, 'p1', { title: 'X' }))).toEqual({ status: 403, code: 'FORBIDDEN' });
  });

  it('progetto CONCLUSO non modificabile: 409 PROJECT_CONCLUDED', async () => {
    t.prisma.project.findUnique.mockResolvedValue(project({ status: 'CONCLUSO' }));
    expect(await failure(t.projects.update(OWNER, 'p1', { title: 'X' }))).toEqual({
      status: 409,
      code: 'PROJECT_CONCLUDED',
    });
    expect(t.prisma.project.update).not.toHaveBeenCalled();
  });

  it('progetto eliminato: 404 anche per il proprietario', async () => {
    t.prisma.project.findUnique.mockResolvedValue(project({ deletedAt: new Date() }));
    expect((await failure(t.projects.update(OWNER, 'p1', { title: 'X' }))).code).toBe('PROJECT_NOT_FOUND');
  });
});

describe('ProjectsService · cambio di stato (RF-08)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
    t.prisma.projectMember.findMany.mockResolvedValue([{ userId: 'member-1' }]);
  });

  it('IDEA → IN_CORSO: riga nello storico e notifica ai membri (non al proprietario)', async () => {
    await t.projects.changeStatus(OWNER, 'p1', 'IN_CORSO');

    expect(t.prisma.projectLog.create).toHaveBeenCalledWith({
      data: { projectId: 'p1', action: 'CAMBIO_STATO', actorId: OWNER.id, fromStatus: 'IDEA', toStatus: 'IN_CORSO' },
    });
    expect(t.prisma.projectMember.findMany.mock.calls[0][0].where).toMatchObject({ userId: { not: OWNER.id } });
    expect(t.notifications.notify.mock.calls[0][0]).toMatchObject({
      recipientId: 'member-1',
      type: 'STATO_PROGETTO_CAMBIATO',
      payload: { projectId: 'p1', fromStatus: 'IDEA', toStatus: 'IN_CORSO' },
    });
    expect(t.seats.cancelPending).not.toHaveBeenCalled();
  });

  it('→ CONCLUSO: data di chiusura, ruoli chiusi, richieste in attesa annullate', async () => {
    await t.projects.changeStatus(OWNER, 'p1', 'CONCLUSO');

    expect(t.prisma.project.update.mock.calls[0][0].data).toMatchObject({ status: 'CONCLUSO', concludedAt: expect.any(Date) });
    expect(t.prisma.projectRole.updateMany).toHaveBeenCalledWith({ where: { projectId: 'p1' }, data: { status: 'CHIUSO' } });
    expect(t.seats.cancelPending.mock.calls[0][2]).toBe('PROJECT_CONCLUDED');
  });

  it('→ ABBANDONATO: come CONCLUSO, con la causa giusta per chi aveva richieste in attesa', async () => {
    await t.projects.changeStatus(OWNER, 'p1', 'ABBANDONATO');
    expect(t.prisma.project.update.mock.calls[0][0].data).toMatchObject({ status: 'ABBANDONATO', concludedAt: expect.any(Date) });
    expect(t.prisma.projectRole.updateMany).toHaveBeenCalledWith({ where: { projectId: 'p1' }, data: { status: 'CHIUSO' } });
    t.prisma.project.findUnique.mockResolvedValue(project({ status: 'ABBANDONATO' }));
    expect((await failure(t.projects.changeStatus(OWNER, 'p1', 'IN_CORSO'))).code).toBe('PROJECT_CONCLUDED');
  });

  it('da CONCLUSO non si torna indietro: 409 PROJECT_CONCLUDED', async () => {
    t.prisma.project.findUnique.mockResolvedValue(project({ status: 'CONCLUSO' }));
    expect((await failure(t.projects.changeStatus(OWNER, 'p1', 'IDEA'))).code).toBe('PROJECT_CONCLUDED');
  });

  it('stesso stato: 409 INVALID_STATUS_TRANSITION', async () => {
    expect((await failure(t.projects.changeStatus(OWNER, 'p1', 'IDEA'))).code).toBe('INVALID_STATUS_TRANSITION');
    expect(t.prisma.project.update).not.toHaveBeenCalled();
  });

  it('solo il proprietario: 403', async () => {
    expect((await failure(t.projects.changeStatus(OTHER, 'p1', 'CONCLUSO'))).status).toBe(403);
  });
});

describe('ProjectsService · eliminazione (RF-08)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('eliminazione logica con motivo, nello storico; una notifica a testa, proprietario escluso', async () => {
    t.prisma.projectMember.findMany.mockResolvedValue([{ userId: OWNER.id }, { userId: 'member-1' }]);
    t.seats.cancelPending.mockResolvedValue({ affectedUserIds: ['candidate-1', 'member-1'] });

    await t.projects.remove(OWNER, 'p1', 'Il progetto non va più avanti');

    expect(t.prisma.project.update.mock.calls[0][0].data).toEqual({
      deletedAt: expect.any(Date),
      deletionReason: 'Il progetto non va più avanti',
    });
    expect(t.prisma.projectLog.create).toHaveBeenCalledWith({
      data: { projectId: 'p1', action: 'ELIMINAZIONE', actorId: OWNER.id, reason: 'Il progetto non va più avanti' },
    });
    expect(t.seats.cancelPending.mock.calls[0][2]).toBe('PROJECT_DELETED');
    expect(t.seats.cancelPending.mock.calls[0][3]).toEqual({ notify: false });
    const recipients = t.notifications.notify.mock.calls.map(([n]) => n.recipientId).sort();
    expect(recipients).toEqual(['candidate-1', 'member-1']);
    expect(t.notifications.notify.mock.calls[0][0]).toMatchObject({
      type: 'PROGETTO_ELIMINATO',
      payload: { reason: 'Il progetto non va più avanti' },
    });
  });

  it('si può eliminare anche un progetto CONCLUSO', async () => {
    t.prisma.project.findUnique.mockResolvedValue(project({ status: 'CONCLUSO' }));
    await t.projects.remove(OWNER, 'p1', 'Motivo');
    expect(t.prisma.project.update).toHaveBeenCalled();
  });

  it('solo il proprietario: 403', async () => {
    expect((await failure(t.projects.remove(OTHER, 'p1', 'Motivo'))).status).toBe(403);
  });
});

describe('ProjectsService · copertina', () => {
  let t: ReturnType<typeof setup>;
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  beforeEach(() => {
    t = setup();
  });

  it('salva la nuova immagine e cancella la vecchia', async () => {
    t.prisma.project.findUnique.mockResolvedValue(project({ imagePath: 'projects/old.png' }));
    t.storage.save.mockResolvedValue('projects/new.png');

    await t.projects.setImage(OWNER, 'p1', { buffer: png, originalname: 'x.png', size: png.length });

    expect(t.storage.save).toHaveBeenCalledWith('projects', png, 'png');
    expect(t.prisma.project.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { imagePath: 'projects/new.png' } });
    expect(t.storage.remove).toHaveBeenCalledWith('projects/old.png');
  });

  it('un PDF rinominato .png: 400 FILE_TYPE_NOT_ALLOWED', async () => {
    const pdf = Buffer.from('%PDF-1.7');
    expect(
      (await failure(t.projects.setImage(OWNER, 'p1', { buffer: pdf, originalname: 'x.png', size: pdf.length }))).code,
    ).toBe('FILE_TYPE_NOT_ALLOWED');
    expect(t.storage.save).not.toHaveBeenCalled();
  });

  it('senza file: 400 IMAGE_REQUIRED', async () => {
    expect((await failure(t.projects.setImage(OWNER, 'p1', undefined))).code).toBe('IMAGE_REQUIRED');
  });
});

describe('ProjectRolesService · posti e stato del ruolo (RF-09)', () => {
  let t: ReturnType<typeof setup>;
  const role = (over: object = {}) => ({
    id: 'r1',
    title: 'Programmatore',
    seats: 3,
    status: 'APERTO',
    skills: [],
    _count: { members: 2 },
    ...over,
  });
  beforeEach(() => {
    t = setup();
    t.prisma.projectRole.findFirst.mockResolvedValue(role());
  });

  it('posti sotto quelli occupati: 400 SEATS_BELOW_TAKEN', async () => {
    expect(await failure(t.roles.update(OWNER, 'p1', 'r1', { seats: 1 }))).toEqual({
      status: 400,
      code: 'SEATS_BELOW_TAKEN',
    });
    expect(t.prisma.projectRole.update).not.toHaveBeenCalled();
  });

  it('cambio posti: riga POSTI_MODIFICATI e ricalcolo dello stato', async () => {
    await t.roles.update(OWNER, 'p1', 'r1', { seats: 2 });

    expect(t.prisma.projectLog.create).toHaveBeenCalledWith({
      data: { projectId: 'p1', action: 'POSTI_MODIFICATI', actorId: OWNER.id, roleId: 'r1', oldSeats: 3, newSeats: 2 },
    });
    expect(t.seats.recalculate).toHaveBeenCalledWith(t.prisma, 'r1', { reopenIfFree: false, actorId: OWNER.id });
  });

  it('ruolo chiuso perché pieno e posti aumentati: si riapre (reopenIfFree)', async () => {
    t.prisma.projectRole.findFirst.mockResolvedValue(role({ seats: 2, status: 'CHIUSO' }));
    await t.roles.update(OWNER, 'p1', 'r1', { seats: 3 });
    expect(t.seats.recalculate.mock.calls[0][2]).toMatchObject({ reopenIfFree: true });
  });

  it('stessi posti: niente storico', async () => {
    await t.roles.update(OWNER, 'p1', 'r1', { seats: 3, title: 'Sviluppatore' });
    expect(t.prisma.projectLog.create).not.toHaveBeenCalled();
    expect(t.seats.recalculate).not.toHaveBeenCalled();
  });

  it('chiusura a mano: richieste in attesa annullate', async () => {
    await t.roles.close(OWNER, 'p1', 'r1');
    expect(t.prisma.projectRole.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'CHIUSO' } });
    expect(t.seats.cancelPending.mock.calls[0][2]).toBe('ROLE_CLOSED');
  });

  it('riaprire un ruolo pieno: 409 ROLE_FULL', async () => {
    t.prisma.projectRole.findFirst.mockResolvedValue(role({ seats: 2, status: 'CHIUSO' }));
    expect((await failure(t.roles.reopen(OWNER, 'p1', 'r1'))).code).toBe('ROLE_FULL');
  });

  it('ruolo di un altro progetto: 404 ROLE_NOT_FOUND', async () => {
    t.prisma.projectRole.findFirst.mockResolvedValue(null);
    expect((await failure(t.roles.close(OWNER, 'p1', 'r9'))).code).toBe('ROLE_NOT_FOUND');
  });

  it('niente modifiche ai ruoli su un progetto CONCLUSO: 409', async () => {
    t.prisma.project.findUnique.mockResolvedValue(project({ status: 'CONCLUSO' }));
    expect((await failure(t.roles.add(OWNER, 'p1', { title: 'X', seats: 1, skills: [] }))).code).toBe('PROJECT_CONCLUDED');
  });
});
