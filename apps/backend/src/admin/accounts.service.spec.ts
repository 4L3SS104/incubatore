import { HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditLogService } from '../audit/audit-log.service.js';
import { hashToken } from '../auth/tokens.js';
import type { MailService } from '../mail/mail.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RoleSeatsService } from '../projects/role-seats.service.js';
import type { StorageService } from '../storage/storage.service.js';
import { AccountsService } from './accounts.service.js';

const ADMIN = 'admin-1';
const USER = 'user-1';
const input = { firstName: 'Giulia', lastName: 'Rossi', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' as const };

const row = (over: object = {}) => ({
  id: USER,
  ...input,
  status: 'ATTIVO',
  statusReason: null,
  avatarPath: 'avatars/a.png',
  profileHiddenAt: null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  ...over,
});

function setup() {
  const many = () => ({
    findMany: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
  });
  const prisma = {
    allowedEmailDomain: { findFirst: vi.fn().mockResolvedValue({ id: 'd1' }) },
    user: { ...many(), create: vi.fn().mockResolvedValue(row()), findUnique: vi.fn(), count: vi.fn().mockResolvedValue(2) },
    authToken: many(),
    refreshToken: many(),
    notification: many(),
    userSkill: many(),
    skillProof: many(),
    profileLink: many(),
    application: many(),
    invitation: many(),
    project: many(),
    projectRole: many(),
    projectMember: many(),
    projectLog: many(),
    $queryRaw: vi.fn().mockResolvedValue([]),
    $executeRaw: vi.fn().mockResolvedValue(0),
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  prisma.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
    Promise.resolve(where.id === ADMIN ? { role: 'ADMIN', status: 'ATTIVO' } : row()),
  );
  const audit = { record: vi.fn() };
  const mail = { link: vi.fn((path: string, q: Record<string, string>) => `https://nido.test/${path}?${new URLSearchParams(q)}`) };
  const notifications = { notify: vi.fn() };
  const seats = { cancelPending: vi.fn(), recalculate: vi.fn() };
  const storage = { remove: vi.fn() };
  const service = new AccountsService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditLogService,
    mail as unknown as MailService,
    notifications as unknown as NotificationsService,
    seats as unknown as RoleSeatsService,
    storage as unknown as StorageService,
  );
  return { prisma, audit, notifications, seats, storage, service };
}

async function code(promise: Promise<unknown>): Promise<string> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  return ((err as HttpException).getResponse() as { code: string }).code;
}

describe('AccountsService (RF-03, RF-04)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('crea: account attivo, nel DB solo l’hash del token, link di 24 ore nella risposta', async () => {
    const { passwordLink } = await t.service.create(ADMIN, input);
    const data = t.prisma.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ ...input, status: 'ATTIVO', emailVerifiedAt: expect.any(Date) });
    expect(data.passwordHash).toMatch(/^\$argon2/);

    const url = new URL(passwordLink.url);
    const saved = t.prisma.authToken.create.mock.calls[0][0].data;
    expect(saved.tokenHash).toBe(hashToken(url.searchParams.get('token')!));
    expect(JSON.stringify(saved)).not.toContain(url.searchParams.get('token'));
    expect(url.searchParams.get('nuovo')).toBe('1');
    expect(saved.expiresAt.getTime() - Date.now()).toBeGreaterThan(23 * 3600_000);
    // Il link dà accesso all'account: non deve finire nel log.
    expect(JSON.stringify(t.audit.record.mock.calls[0][0])).not.toContain('token');
  });

  it('crea: dominio non ammesso ed email già usata', async () => {
    t.prisma.allowedEmailDomain.findFirst.mockResolvedValueOnce(null);
    expect(await code(t.service.create(ADMIN, input))).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
    t.prisma.user.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: 'test' }));
    expect(await code(t.service.create(ADMIN, input))).toBe('EMAIL_ALREADY_REGISTERED');
  });

  it('link password: annulla i precedenti; non per sé stessi né per account non attivi', async () => {
    await t.service.createPasswordLink(ADMIN, USER);
    expect(t.prisma.authToken.updateMany).toHaveBeenCalledWith({
      where: { userId: USER, type: 'RESET_PASSWORD', usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
    expect(t.audit.record.mock.calls[0][0].action).toBe('LINK_PASSWORD_CREATO');
    expect(await code(t.service.createPasswordLink(ADMIN, ADMIN))).toBe('CANNOT_TARGET_SELF');
    t.prisma.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(where.id === ADMIN ? { role: 'ADMIN', status: 'ATTIVO' } : row({ status: 'SOSPESO' })),
    );
    expect(await code(t.service.createPasswordLink(ADMIN, USER))).toBe('USER_NOT_ACTIVE');
  });

  it('elimina: dati personali cancellati, file tolti, motivo nel log', async () => {
    t.prisma.skillProof.findMany.mockResolvedValue([{ imagePath: 'proofs/p.png' }]);
    await t.service.remove(ADMIN, USER, 'Richiesta');
    const data = t.prisma.user.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ firstName: 'Utente', lastName: 'eliminato', status: 'ELIMINATO', bio: null, avatarPath: null });
    expect(JSON.stringify(data)).not.toMatch(/Giulia|Rossi|giulia@/);
    for (const m of ['refreshToken', 'authToken', 'userSkill', 'profileLink'] as const) {
      expect(t.prisma[m].deleteMany).toHaveBeenCalledWith({ where: { userId: USER } });
    }
    expect(t.storage.remove.mock.calls.flat()).toEqual(['avatars/a.png', 'proofs/p.png']);
    expect(t.audit.record.mock.calls[0][0]).toMatchObject({ action: 'ACCOUNT_ELIMINATO', reason: 'Richiesta' });
  });

  it('elimina: i suoi progetti diventano ABBANDONATO e dai team degli altri esce, liberando il posto', async () => {
    t.prisma.project.findMany.mockResolvedValue([{ id: 'p1', title: 'App', status: 'IN_CORSO', roles: [{ id: 'r1', title: 'Dev' }] }]);
    t.prisma.projectMember.findMany
      .mockResolvedValueOnce([{ userId: 'compagno' }]) // team del suo progetto
      .mockResolvedValueOnce([{ id: 'm2', roleId: 'r2', project: { id: 'p2', title: 'Altro' } }]) // le sue partecipazioni
      .mockResolvedValueOnce([{ userId: 'proprietario' }]); // team dell'altro progetto
    await t.service.remove(ADMIN, USER, 'Richiesta');
    expect(t.prisma.project.update.mock.calls[0][0]).toMatchObject({ where: { id: 'p1' }, data: { status: 'ABBANDONATO' } });
    expect(t.prisma.projectMember.update).toHaveBeenCalledWith({ where: { id: 'm2' }, data: { leftAt: expect.any(Date) } });
    expect(t.seats.recalculate.mock.calls[0][1]).toBe('r2');
    expect(t.notifications.notify.mock.calls.map(([n]) => [n.recipientId, n.type])).toEqual([
      ['compagno', 'STATO_PROGETTO_CAMBIATO'],
      ['proprietario', 'MEMBRO_USCITO'],
    ]);
  });

  it('elimina: non sé stessi, non l’ultimo admin, non due volte; i file restano se fallisce', async () => {
    expect(await code(t.service.remove(ADMIN, ADMIN, 'x'))).toBe('CANNOT_TARGET_SELF');
    const target = (over: object) =>
      t.prisma.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === ADMIN ? { role: 'ADMIN', status: 'ATTIVO' } : row(over)),
      );
    target({ role: 'ADMIN' });
    t.prisma.user.count.mockResolvedValue(1);
    expect(await code(t.service.remove(ADMIN, USER, 'x'))).toBe('LAST_ADMIN');
    target({ status: 'ELIMINATO' });
    expect(await code(t.service.remove(ADMIN, USER, 'x'))).toBe('USER_NOT_FOUND');
    expect(t.storage.remove).not.toHaveBeenCalled();
  });
});
