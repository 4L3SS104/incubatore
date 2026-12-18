import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditLogService } from '../audit/audit-log.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuditLogQueryService, auditLogWhere } from './audit-log-query.service.js';
import { DomainsService, isValidDomain } from './domains.service.js';
import { AdminUsersService, usersWhere } from './users.service.js';

const ADMIN_ID = '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c';
const USER_ID = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
const OTHER_ADMIN_ID = '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e';

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: USER_ID,
    firstName: 'Giulia',
    lastName: 'Bianchi',
    email: 'giulia@studenti.itsincom.it',
    role: 'STUDENTE',
    status: 'ATTIVO',
    statusReason: null,
    avatarPath: null,
    profileHiddenAt: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    ...overrides,
  };
}

function makePrisma() {
  const prisma = {
    user: {
      findMany: vi.fn().mockResolvedValue([row()]),
      findUnique: vi.fn(),
      count: vi.fn().mockResolvedValue(2),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    refreshToken: { updateMany: vi.fn().mockResolvedValue({ count: 2 }) },
    application: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    invitation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    adminAuditLog: { create: vi.fn().mockResolvedValue({}), findMany: vi.fn().mockResolvedValue([]), count: vi.fn() },
    allowedEmailDomain: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  // findUnique: l'admin che agisce, poi l'utente bersaglio.
  prisma.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
    Promise.resolve(where.id === ADMIN_ID ? { role: 'ADMIN', status: 'ATTIVO' } : row({ id: where.id })),
  );
  prisma.user.update.mockImplementation(({ data }: { data: Record<string, unknown> }) => Promise.resolve(row(data)));
  return prisma;
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  return ((err as HttpException).getResponse() as { code: string }).code;
}

describe('AdminUsersService (RF-03)', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: AdminUsersService;

  beforeEach(() => {
    prisma = makePrisma();
    const db = prisma as unknown as PrismaService;
    service = new AdminUsersService(db, new AuditLogService(db));
  });

  it('lista: paginazione lato server con skip/take, totale e admin attivi', async () => {
    prisma.user.count.mockResolvedValueOnce(45).mockResolvedValueOnce(1);
    const page = await service.list({ page: 3, pageSize: 20, role: 'DOCENTE' });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 40, take: 20, where: { role: 'DOCENTE', status: { not: 'ELIMINATO' } } }),
    );
    expect(page).toMatchObject({ total: 45, page: 3, pageSize: 20, activeAdmins: 1 });
    expect(page.items[0]).toMatchObject({ id: USER_ID, createdAt: '2026-12-01T10:00:00.000Z', avatarUrl: null });
  });

  it('filtro testo: ogni parola in nome, cognome o email', () => {
    const where = usersWhere({ q: ' giulia  bian ', status: 'SOSPESO' });
    expect(where.status).toBe('SOSPESO');
    expect(where.AND).toHaveLength(2);
    expect(JSON.stringify(where)).toContain('"contains":"bian"');
  });

  it('cambia ruolo: blocca gli admin, aggiorna e scrive il log con da/a', async () => {
    const user = await service.changeRole(ADMIN_ID, USER_ID, 'DOCENTE');
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(user.role).toBe('DOCENTE');
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'RUOLO_CAMBIATO',
        targetId: USER_ID,
        details: expect.objectContaining({ from: 'STUDENTE', to: 'DOCENTE', name: 'Giulia Bianchi' }),
      }),
    });
    // Docente: le richieste in attesa restano.
    expect(prisma.application.updateMany).not.toHaveBeenCalled();
  });

  it('chi diventa admin perde candidature e inviti in attesa', async () => {
    await service.changeRole(ADMIN_ID, USER_ID, 'ADMIN');
    expect(prisma.application.updateMany).toHaveBeenCalledWith({
      where: { applicantId: USER_ID, status: 'IN_ATTESA' },
      data: { status: 'ANNULLATA' },
    });
    expect(prisma.invitation.updateMany).toHaveBeenCalledWith({
      where: { inviteeId: USER_ID, status: 'IN_ATTESA' },
      data: { status: 'ANNULLATA' },
    });
  });

  it('stesso ruolo: niente modifica e niente log', async () => {
    await service.changeRole(ADMIN_ID, USER_ID, 'STUDENTE');
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it('non sul proprio account: né ruolo né sospensione', async () => {
    expect(await errorCode(service.changeRole(ADMIN_ID, ADMIN_ID, 'STUDENTE'))).toBe('CANNOT_TARGET_SELF');
    expect(await errorCode(service.suspend(ADMIN_ID, ADMIN_ID, 'motivo'))).toBe('CANNOT_TARGET_SELF');
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("non si declassa l'ultimo admin attivo", async () => {
    prisma.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(where.id === ADMIN_ID ? { role: 'ADMIN', status: 'ATTIVO' } : row({ id: where.id, role: 'ADMIN' })),
    );
    prisma.user.count.mockResolvedValue(1);
    expect(await errorCode(service.changeRole(ADMIN_ID, OTHER_ADMIN_ID, 'DOCENTE'))).toBe('LAST_ADMIN');
    expect(await errorCode(service.suspend(ADMIN_ID, OTHER_ADMIN_ID, 'motivo'))).toBe('LAST_ADMIN');
  });

  it('declassare un altro admin va bene se ne restano altri', async () => {
    prisma.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(where.id === ADMIN_ID ? { role: 'ADMIN', status: 'ATTIVO' } : row({ id: where.id, role: 'ADMIN' })),
    );
    prisma.user.count.mockResolvedValue(2);
    const user = await service.changeRole(ADMIN_ID, OTHER_ADMIN_ID, 'STUDENTE');
    expect(user.role).toBe('STUDENTE');
  });

  it('chi agisce è stato declassato nel frattempo: 403', async () => {
    prisma.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(where.id === ADMIN_ID ? { role: 'STUDENTE', status: 'ATTIVO' } : row()),
    );
    expect(await errorCode(service.changeRole(ADMIN_ID, USER_ID, 'DOCENTE'))).toBe('FORBIDDEN');
  });

  it('sospende: stato e motivo, refresh token revocati, richieste annullate, log col motivo', async () => {
    const user = await service.suspend(ADMIN_ID, USER_ID, 'Comportamento scorretto in chat');
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: USER_ID, status: 'ATTIVO' },
      data: { status: 'SOSPESO', statusReason: 'Comportamento scorretto in chat' },
    });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(prisma.application.updateMany).toHaveBeenCalled();
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'ACCOUNT_SOSPESO', reason: 'Comportamento scorretto in chat' }),
    });
    expect(user).toMatchObject({ status: 'SOSPESO', statusReason: 'Comportamento scorretto in chat' });
  });

  it('sospende solo un account attivo', async () => {
    prisma.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(where.id === ADMIN_ID ? { role: 'ADMIN', status: 'ATTIVO' } : row({ status: 'IN_ATTESA' })),
    );
    expect(await errorCode(service.suspend(ADMIN_ID, USER_ID, 'motivo'))).toBe('USER_NOT_ACTIVE');
    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('utente inesistente: 404', async () => {
    prisma.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(where.id === ADMIN_ID ? { role: 'ADMIN', status: 'ATTIVO' } : null),
    );
    expect(await errorCode(service.suspend(ADMIN_ID, USER_ID, 'motivo'))).toBe('USER_NOT_FOUND');
  });

  it('riattiva un sospeso; un account non sospeso dà 409', async () => {
    const user = await service.reactivate(ADMIN_ID, USER_ID);
    expect(user).toMatchObject({ status: 'ATTIVO', statusReason: null });
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'ACCOUNT_RIATTIVATO' }),
    });
    prisma.user.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await errorCode(service.reactivate(ADMIN_ID, USER_ID))).toBe('USER_NOT_SUSPENDED');
  });
});

describe('DomainsService (RF-03)', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: DomainsService;

  beforeEach(() => {
    prisma = makePrisma();
    const db = prisma as unknown as PrismaService;
    service = new DomainsService(db, new AuditLogService(db));
  });

  it('formato del dominio', () => {
    expect(isValidDomain('studenti.itsincom.it')).toBe(true);
    expect(isValidDomain('its-incom.edu')).toBe(true);
    expect(isValidDomain('itsincom')).toBe(false);
    expect(isValidDomain('-its.it')).toBe(false);
    expect(isValidDomain('its..it')).toBe(false);
    expect(isValidDomain('mario@its.it')).toBe(false);
  });

  it('aggiunge e scrive il log', async () => {
    prisma.allowedEmailDomain.create.mockResolvedValue({ id: USER_ID, active: true, createdAt: new Date() });
    const d = await service.create(ADMIN_ID, 'nuovo.it');
    expect(d).toMatchObject({ domain: 'nuovo.it', active: true, users: 0 });
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'DOMINIO_MODIFICATO', details: { name: 'nuovo.it', change: 'AGGIUNTO' } }),
    });
  });

  it('dominio non valido: 400 senza scrivere', async () => {
    expect(await errorCode(service.create(ADMIN_ID, 'non valido'))).toBe('DOMAIN_INVALID');
    expect(prisma.allowedEmailDomain.create).not.toHaveBeenCalled();
  });

  it('disattiva: aggiorna e scrive il log; stesso stato non scrive nulla', async () => {
    prisma.allowedEmailDomain.findUnique.mockResolvedValue({ id: USER_ID, domain: 'its.it', active: true, createdAt: new Date() });
    const d = await service.setActive(ADMIN_ID, USER_ID, false);
    expect(d.active).toBe(false);
    expect(prisma.allowedEmailDomain.update).toHaveBeenCalledWith({ where: { id: USER_ID }, data: { active: false } });
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ details: { name: 'its.it', change: 'DISATTIVATO' } }),
    });
    vi.clearAllMocks();
    await service.setActive(ADMIN_ID, USER_ID, true);
    expect(prisma.allowedEmailDomain.update).not.toHaveBeenCalled();
  });
});

describe('AuditLogQueryService (RF-03)', () => {
  it('filtri per admin, azione e periodo', () => {
    expect(
      auditLogWhere({ adminId: ADMIN_ID, action: 'ACCOUNT_SOSPESO', from: '2026-12-01T00:00:00Z', to: '2026-12-14T23:59:59Z' }),
    ).toEqual({
      adminId: ADMIN_ID,
      action: 'ACCOUNT_SOSPESO',
      createdAt: { gte: new Date('2026-12-01T00:00:00Z'), lte: new Date('2026-12-14T23:59:59Z') },
    });
    expect(auditLogWhere({})).toEqual({});
  });

  it('pagina e date in ISO', async () => {
    const prisma = makePrisma();
    prisma.adminAuditLog.findMany.mockResolvedValue([{ id: 'x', createdAt: new Date('2026-12-14T10:00:00Z') }]);
    prisma.adminAuditLog.count.mockResolvedValue(1);
    const page = await new AuditLogQueryService(prisma as unknown as PrismaService).list({ page: 2, pageSize: 10 });
    expect(prisma.adminAuditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 10, take: 10 }));
    expect(page).toEqual({ items: [{ id: 'x', createdAt: '2026-12-14T10:00:00.000Z' }], total: 1, page: 2, pageSize: 10 });
  });
});
