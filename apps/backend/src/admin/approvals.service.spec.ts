import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditLogService } from '../audit/audit-log.service.js';
import type { MailService } from '../mail/mail.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ApprovalsService } from './approvals.service.js';

const ADMIN_ID = '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c';
const USER_ID = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';

/** Utente in attesa con email verificata: ogni test cambia solo quello che gli serve. */
function pendingUser(overrides: Record<string, unknown> = {}) {
  return {
    id: USER_ID,
    email: 'giulia.rossi@studenti.itsincom.it',
    firstName: 'Giulia',
    lastName: 'Rossi',
    status: 'IN_ATTESA',
    emailVerifiedAt: new Date('2026-12-11T15:05:00Z'),
    ...overrides,
  };
}

function makePrisma() {
  const prisma = {
    user: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(pendingUser()),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    refreshToken: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    adminAuditLog: { create: vi.fn().mockResolvedValue({}) },
    notification: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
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

describe('ApprovalsService (RF-02)', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let mail: { sendAccountApproved: ReturnType<typeof vi.fn>; sendAccountRejected: ReturnType<typeof vi.fn> };
  let service: ApprovalsService;

  beforeEach(() => {
    prisma = makePrisma();
    mail = { sendAccountApproved: vi.fn().mockResolvedValue(undefined), sendAccountRejected: vi.fn().mockResolvedValue(undefined) };
    const db = prisma as unknown as PrismaService;
    service = new ApprovalsService(db, new AuditLogService(db), new NotificationsService(db), mail as unknown as MailService);
  });

  describe('listPending', () => {
    it('separa verificati e non verificati, con dominio e percorso, date in ISO', async () => {
      prisma.user.findMany.mockResolvedValue([
        { ...pendingUser(), createdAt: new Date('2026-12-10T08:00:00Z'), studyPath: { name: 'Web Developer' } },
        {
          ...pendingUser({ id: 'u2', email: 'marco@docenti.itsincom.it', emailVerifiedAt: null }),
          createdAt: new Date('2026-12-11T08:00:00Z'),
          studyPath: null,
        },
      ]);

      const { verified, unverified } = await service.listPending();

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'IN_ATTESA' }, orderBy: { createdAt: 'asc' } }),
      );
      expect(verified).toEqual([
        expect.objectContaining({
          id: USER_ID,
          domain: 'studenti.itsincom.it',
          studyPath: 'Web Developer',
          createdAt: '2026-12-10T08:00:00.000Z',
          emailVerifiedAt: '2026-12-11T15:05:00.000Z',
        }),
      ]);
      expect(unverified).toEqual([expect.objectContaining({ id: 'u2', domain: 'docenti.itsincom.it', studyPath: null, emailVerifiedAt: null })]);
    });
  });

  describe('approve', () => {
    it("rende l'account ATTIVO, scrive il log, crea la notifica e manda l'email", async () => {
      await expect(service.approve(ADMIN_ID, USER_ID)).resolves.toEqual({ id: USER_ID, status: 'ATTIVO' });

      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: USER_ID, status: 'IN_ATTESA', emailVerifiedAt: { not: null } },
        data: { status: 'ATTIVO', statusReason: null },
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId: ADMIN_ID,
          action: 'ACCOUNT_APPROVATO',
          targetType: 'user',
          targetId: USER_ID,
          details: { email: 'giulia.rossi@studenti.itsincom.it', name: 'Giulia Rossi' },
        }),
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: { recipientId: USER_ID, type: 'ACCOUNT_APPROVATO', payload: {} },
      });
      expect(mail.sendAccountApproved).toHaveBeenCalledWith('giulia.rossi@studenti.itsincom.it', 'Giulia');
    });

    it('email non verificata: 409 EMAIL_NOT_VERIFIED, nessuna modifica', async () => {
      prisma.user.findUnique.mockResolvedValue(pendingUser({ emailVerifiedAt: null }));
      expect(await errorCode(service.approve(ADMIN_ID, USER_ID))).toBe('EMAIL_NOT_VERIFIED');
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
      expect(mail.sendAccountApproved).not.toHaveBeenCalled();
    });

    it.each(['ATTIVO', 'RIFIUTATO', 'SOSPESO'])('account %s: 409 USER_NOT_PENDING', async (status) => {
      prisma.user.findUnique.mockResolvedValue(pendingUser({ status }));
      expect(await errorCode(service.approve(ADMIN_ID, USER_ID))).toBe('USER_NOT_PENDING');
      expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
    });

    it('utente inesistente: 404 USER_NOT_FOUND', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      expect(await errorCode(service.approve(ADMIN_ID, USER_ID))).toBe('USER_NOT_FOUND');
    });

    it('due admin insieme: il secondo trova lo stato già cambiato e non scrive log né notifica', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      expect(await errorCode(service.approve(ADMIN_ID, USER_ID))).toBe('USER_NOT_PENDING');
      expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it("SMTP spento: l'approvazione resta valida", async () => {
      mail.sendAccountApproved.mockRejectedValue(new Error('ECONNREFUSED'));
      await expect(service.approve(ADMIN_ID, USER_ID)).resolves.toEqual({ id: USER_ID, status: 'ATTIVO' });
    });
  });

  describe('bulkApprove', () => {
    it('approva quelli validi e salta gli altri con il motivo', async () => {
      const ok = USER_ID;
      const unverified = '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e';
      const missing = '3e9f4076-c051-4dbe-a9f4-5c7b1a2d4e6f';
      prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => {
        if (where.id === ok) return pendingUser();
        if (where.id === unverified) return pendingUser({ id: unverified, emailVerifiedAt: null });
        return null;
      });

      const result = await service.bulkApprove(ADMIN_ID, [ok, unverified, missing, ok]);

      expect(result).toEqual({
        approved: [ok],
        skipped: [
          { id: unverified, code: 'EMAIL_NOT_VERIFIED' },
          { id: missing, code: 'USER_NOT_FOUND' },
        ],
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledTimes(1); // gli id ripetuti contano una volta
    });
  });

  describe('reject', () => {
    it('rende l\'account RIFIUTATO con il motivo, log, notifica ed email', async () => {
      await expect(service.reject(ADMIN_ID, USER_ID, 'Non iscritto')).resolves.toEqual({ id: USER_ID, status: 'RIFIUTATO' });

      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: USER_ID, status: 'IN_ATTESA' },
        data: { status: 'RIFIUTATO', statusReason: 'Non iscritto' },
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ action: 'ACCOUNT_RIFIUTATO', reason: 'Non iscritto' }),
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: { recipientId: USER_ID, type: 'ACCOUNT_RIFIUTATO', payload: { reason: 'Non iscritto' } },
      });
      expect(mail.sendAccountRejected).toHaveBeenCalledWith('giulia.rossi@studenti.itsincom.it', 'Giulia', 'Non iscritto');
    });

    it('senza motivo: statusReason null', async () => {
      await service.reject(ADMIN_ID, USER_ID);
      expect(prisma.user.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'RIFIUTATO', statusReason: null } }),
      );
    });

    it("si può rifiutare anche chi non ha verificato l'email", async () => {
      prisma.user.findUnique.mockResolvedValue(pendingUser({ emailVerifiedAt: null }));
      await expect(service.reject(ADMIN_ID, USER_ID)).resolves.toEqual({ id: USER_ID, status: 'RIFIUTATO' });
    });

    it('account già attivo: 409 USER_NOT_PENDING (per togliere un attivo si sospende, RF-03)', async () => {
      prisma.user.findUnique.mockResolvedValue(pendingUser({ status: 'ATTIVO' }));
      expect(await errorCode(service.reject(ADMIN_ID, USER_ID))).toBe('USER_NOT_PENDING');
      expect(mail.sendAccountRejected).not.toHaveBeenCalled();
    });
  });
});
