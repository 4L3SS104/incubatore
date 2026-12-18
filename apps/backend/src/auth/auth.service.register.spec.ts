import { HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config/env.js';
import type { MailService } from '../mail/mail.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService, RESEND_COOLDOWN_MS } from './auth.service.js';
import { hashToken } from './tokens.js';

const input = {
  firstName: 'Giulia',
  lastName: 'Rossi',
  email: 'Giulia.Rossi@Studenti.ItsIncom.it',
  password: 'Prova123!',
  acceptPrivacy: true,
};

function makePrisma() {
  const prisma = {
    allowedEmailDomain: { findFirst: vi.fn().mockResolvedValue({ id: 'd1', domain: 'studenti.itsincom.it', active: true }) },
    studyPath: { findFirst: vi.fn().mockResolvedValue({ id: 'sp1', name: 'Web Developer', active: true }) },
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'u1' }),
      update: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([{ id: 'admin1' }, { id: 'admin2' }]),
    },
    authToken: {
      findUnique: vi.fn(),
      findFirst: vi.fn().mockResolvedValue(null),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      create: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn(),
  };
  // Transazione interattiva: callback con lo stesso client; array: si aspettano le promise.
  prisma.$transaction.mockImplementation((arg: unknown) =>
    typeof arg === 'function' ? (arg as (tx: typeof prisma) => unknown)(prisma) : Promise.all(arg as unknown[]),
  );
  return prisma;
}

/** Il `code` della risposta di errore, per confrontarlo nei test. */
async function errorCode(promise: Promise<unknown>): Promise<string> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  return ((err as HttpException).getResponse() as { code: string }).code;
}

describe('AuthService', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let mail: { sendVerifyEmail: ReturnType<typeof vi.fn> };
  let notifications: { notify: ReturnType<typeof vi.fn> };
  let service: AuthService;

  beforeEach(() => {
    prisma = makePrisma();
    notifications = { notify: vi.fn().mockResolvedValue(undefined) };
    mail = { sendVerifyEmail: vi.fn().mockResolvedValue(undefined) };
    // JwtService e config servono solo al login (RF-04): qui bastano dei valori vuoti.
    service = new AuthService(
      prisma as unknown as PrismaService,
      new JwtService(),
      {} as AppConfig,
      mail as unknown as MailService,
      notifications as unknown as NotificationsService,
    );
  });

  describe('register', () => {
    it("crea l'utente IN_ATTESA con email in minuscolo, password hashata e token salvato come hash", async () => {
      const res = await service.register(input);

      expect(res).toEqual({ email: 'giulia.rossi@studenti.itsincom.it', status: 'IN_ATTESA' });
      expect(prisma.allowedEmailDomain.findFirst).toHaveBeenCalledWith({
        where: { domain: 'studenti.itsincom.it', active: true },
      });
      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data.email).toBe('giulia.rossi@studenti.itsincom.it');
      expect(data.passwordHash).toMatch(/^\$argon2/);
      expect(data.passwordHash).not.toContain(input.password);

      const tokenRow = data.authTokens.create;
      expect(tokenRow.type).toBe('VERIFICA_EMAIL');
      const sentToken = mail.sendVerifyEmail.mock.calls[0][2] as string;
      expect(tokenRow.tokenHash).toBe(hashToken(sentToken));
      expect(tokenRow.tokenHash).not.toBe(sentToken);
      const ttl = tokenRow.expiresAt.getTime() - Date.now();
      expect(ttl).toBeGreaterThan(23 * 3600 * 1000);
      expect(ttl).toBeLessThanOrEqual(24 * 3600 * 1000);
    });

    it('rifiuta un dominio non ammesso o disattivato', async () => {
      prisma.allowedEmailDomain.findFirst.mockResolvedValue(null);
      expect(await errorCode(service.register({ ...input, email: 'giulia@gmail.com' }))).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(mail.sendVerifyEmail).not.toHaveBeenCalled();
    });

    it("rifiuta un'email già registrata", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'esistente' });
      expect(await errorCode(service.register(input))).toBe('EMAIL_ALREADY_REGISTERED');
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("rifiuta l'email doppia anche se arriva nello stesso istante (vincolo unique)", async () => {
      prisma.user.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' }),
      );
      expect(await errorCode(service.register(input))).toBe('EMAIL_ALREADY_REGISTERED');
    });

    it('rifiuta un percorso di studio inesistente o disattivato', async () => {
      prisma.studyPath.findFirst.mockResolvedValue(null);
      const studyPathId = '6f1c1d3a-1b2c-4d5e-8f90-1234567890ab';
      expect(await errorCode(service.register({ ...input, studyPathId }))).toBe('STUDY_PATH_NOT_FOUND');
    });

    it("se l'email non parte l'account resta creato", async () => {
      mail.sendVerifyEmail.mockRejectedValue(new Error('SMTP giù'));
      await expect(service.register(input)).resolves.toMatchObject({ status: 'IN_ATTESA' });
      expect(prisma.user.create).toHaveBeenCalled();
    });
  });

  describe('verifyEmail', () => {
    const token = 'x'.repeat(43);
    const validRecord = () => ({
      id: 't1',
      userId: 'u1',
      type: 'VERIFICA_EMAIL',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { status: 'IN_ATTESA', emailVerifiedAt: null, firstName: 'Giulia', lastName: 'Rossi' },
    });

    it("verifica l'email, consuma il token e restituisce lo stato dell'account", async () => {
      prisma.authToken.findUnique.mockResolvedValue(validRecord());

      const res = await service.verifyEmail(token);

      expect(prisma.authToken.findUnique.mock.calls[0][0].where).toEqual({ tokenHash: hashToken(token) });
      expect(prisma.authToken.updateMany).toHaveBeenCalledWith({
        where: { id: 't1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { emailVerifiedAt: expect.any(Date) } });
      expect(res.status).toBe('IN_ATTESA');
      expect(new Date(res.emailVerifiedAt).toISOString()).toBe(res.emailVerifiedAt);
    });

    it('avvisa ogni admin attivo che c’è un account da approvare (RF-02, RF-15)', async () => {
      prisma.authToken.findUnique.mockResolvedValue(validRecord());
      await service.verifyEmail(token);
      expect(prisma.user.findMany.mock.calls[0][0].where).toEqual({ role: 'ADMIN', status: 'ATTIVO' });
      expect(notifications.notify.mock.calls.map(([n]) => n)).toEqual(
        ['admin1', 'admin2'].map((recipientId) => ({
          recipientId,
          type: 'NUOVA_REGISTRAZIONE',
          payload: { actorId: 'u1', actorName: 'Giulia Rossi' },
        })),
      );
    });

    it('nessuna notifica se l’account non è più in attesa', async () => {
      prisma.authToken.findUnique.mockResolvedValue({ ...validRecord(), user: { ...validRecord().user, status: 'RIFIUTATO' } });
      await service.verifyEmail(token);
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('token sconosciuto o di un altro tipo: non valido', async () => {
      prisma.authToken.findUnique.mockResolvedValue(null);
      expect(await errorCode(service.verifyEmail(token))).toBe('TOKEN_INVALID');

      prisma.authToken.findUnique.mockResolvedValue({ ...validRecord(), type: 'RESET_PASSWORD' });
      expect(await errorCode(service.verifyEmail(token))).toBe('TOKEN_INVALID');
    });

    it('token già usato', async () => {
      prisma.authToken.findUnique.mockResolvedValue({ ...validRecord(), usedAt: new Date() });
      expect(await errorCode(service.verifyEmail(token))).toBe('TOKEN_USED');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('token scaduto', async () => {
      prisma.authToken.findUnique.mockResolvedValue({ ...validRecord(), expiresAt: new Date(Date.now() - 1000) });
      expect(await errorCode(service.verifyEmail(token))).toBe('TOKEN_EXPIRED');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('due click contemporanei: il secondo trova il token già consumato', async () => {
      prisma.authToken.findUnique.mockResolvedValue(validRecord());
      prisma.authToken.updateMany.mockResolvedValue({ count: 0 });
      expect(await errorCode(service.verifyEmail(token))).toBe('TOKEN_USED');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('resendVerification', () => {
    const pending = { id: 'u1', firstName: 'Giulia', status: 'IN_ATTESA', emailVerifiedAt: null };

    it('invalida i link precedenti e ne manda uno nuovo', async () => {
      prisma.user.findUnique.mockResolvedValue(pending);

      await service.resendVerification(' Giulia.Rossi@studenti.itsincom.it ');

      expect(prisma.user.findUnique.mock.calls[0][0].where).toEqual({ email: 'giulia.rossi@studenti.itsincom.it' });
      expect(prisma.authToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u1', type: 'VERIFICA_EMAIL', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
      expect(prisma.authToken.create).toHaveBeenCalled();
      expect(mail.sendVerifyEmail).toHaveBeenCalledWith('giulia.rossi@studenti.itsincom.it', 'Giulia', expect.any(String));
    });

    it("non fa nulla (in silenzio) se l'email non esiste o è già verificata", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.resendVerification('nessuno@itsincom.it')).resolves.toBeUndefined();

      prisma.user.findUnique.mockResolvedValue({ ...pending, emailVerifiedAt: new Date() });
      await expect(service.resendVerification('giulia.rossi@studenti.itsincom.it')).resolves.toBeUndefined();

      expect(mail.sendVerifyEmail).not.toHaveBeenCalled();
    });

    it("non manda più di un'email al minuto", async () => {
      prisma.user.findUnique.mockResolvedValue(pending);
      prisma.authToken.findFirst.mockResolvedValue({ createdAt: new Date(Date.now() - RESEND_COOLDOWN_MS / 2) });

      await service.resendVerification('giulia.rossi@studenti.itsincom.it');

      expect(prisma.authToken.create).not.toHaveBeenCalled();
      expect(mail.sendVerifyEmail).not.toHaveBeenCalled();
    });
  });
});
