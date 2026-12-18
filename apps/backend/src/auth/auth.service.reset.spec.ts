import { HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config/env.js';
import type { MailService } from '../mail/mail.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService, RESET_COOLDOWN_MS, RESET_PASSWORD_TTL_MS } from './auth.service.js';
import { hashToken } from './tokens.js';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const TOKEN = 'token-di-prova-lungo-abbastanza-per-il-dto';

function makePrisma() {
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue({ id: USER_ID, firstName: 'Mario', status: 'ATTIVO' }),
      update: vi.fn().mockResolvedValue({}),
    },
    authToken: {
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      create: vi.fn().mockResolvedValue({}),
    },
    refreshToken: {
      updateMany: vi.fn().mockResolvedValue({ count: 2 }),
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

/** Token di reset salvato nel DB: di base valido, ogni test cambia solo quello che gli serve. */
function resetRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'rt1',
    userId: USER_ID,
    type: 'RESET_PASSWORD',
    tokenHash: hashToken(TOKEN),
    expiresAt: new Date(Date.now() + RESET_PASSWORD_TTL_MS),
    usedAt: null,
    createdAt: new Date(),
    user: { privacyAcceptedAt: new Date('2026-12-18T10:00:00Z') },
    ...overrides,
  };
}

describe('AuthService · password dimenticata e reset (RF-04)', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let mail: { sendResetPassword: ReturnType<typeof vi.fn> };
  let service: AuthService;

  beforeEach(() => {
    prisma = makePrisma();
    mail = { sendResetPassword: vi.fn().mockResolvedValue(undefined) };
    service = new AuthService(
      prisma as unknown as PrismaService,
      new JwtService(),
      {} as AppConfig,
      mail as unknown as MailService,
      {} as NotificationsService,
    );
  });

  describe('forgotPassword', () => {
    it("account attivo: salva solo l'hash del token (1 ora) e manda il link per email", async () => {
      await service.forgotPassword('  Mario.Rossi@Studenti.ItsIncom.it ');

      expect(prisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { email: 'mario.rossi@studenti.itsincom.it' } }),
      );
      const { data } = prisma.authToken.create.mock.calls[0][0];
      expect(data.type).toBe('RESET_PASSWORD');
      expect(data.expiresAt.getTime() - Date.now()).toBeGreaterThan(RESET_PASSWORD_TTL_MS - 5_000);

      const [to, firstName, token] = mail.sendResetPassword.mock.calls[0];
      expect([to, firstName]).toEqual(['mario.rossi@studenti.itsincom.it', 'Mario']);
      expect(token).not.toBe(data.tokenHash);
      expect(hashToken(token)).toBe(data.tokenHash);
    });

    it('i link precedenti non valgono più', async () => {
      await service.forgotPassword('mario.rossi@studenti.itsincom.it');
      expect(prisma.authToken.updateMany).toHaveBeenCalledWith({
        where: { userId: USER_ID, type: 'RESET_PASSWORD', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
    });

    it('email inesistente: nessun errore e nessuna email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.forgotPassword('nessuno@studenti.itsincom.it')).resolves.toBeUndefined();
      expect(mail.sendResetPassword).not.toHaveBeenCalled();
    });

    it.each(['IN_ATTESA', 'RIFIUTATO', 'SOSPESO'])('account %s: nessun errore e nessuna email', async (status) => {
      prisma.user.findUnique.mockResolvedValue({ id: USER_ID, firstName: 'Mario', status });
      await expect(service.forgotPassword('mario.rossi@studenti.itsincom.it')).resolves.toBeUndefined();
      expect(prisma.authToken.create).not.toHaveBeenCalled();
      expect(mail.sendResetPassword).not.toHaveBeenCalled();
    });

    it("seconda richiesta entro un minuto: nessuna nuova email", async () => {
      prisma.authToken.findFirst.mockResolvedValue({ createdAt: new Date(Date.now() - RESET_COOLDOWN_MS / 2) });
      await service.forgotPassword('mario.rossi@studenti.itsincom.it');
      expect(mail.sendResetPassword).not.toHaveBeenCalled();
    });

    it("SMTP spento: nessun errore (la risposta resta uguale per tutti)", async () => {
      mail.sendResetPassword.mockRejectedValue(new Error('ECONNREFUSED'));
      await expect(service.forgotPassword('mario.rossi@studenti.itsincom.it')).resolves.toBeUndefined();
    });
  });

  describe('resetPassword', () => {
    it('salva il nuovo hash, consuma il token e chiude tutte le sessioni', async () => {
      prisma.authToken.findUnique.mockResolvedValue(resetRecord());

      await service.resetPassword(TOKEN, 'Nuova123!');

      expect(prisma.authToken.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { tokenHash: hashToken(TOKEN) } }));
      expect(prisma.authToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'rt1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
      const { where, data } = prisma.user.update.mock.calls[0][0];
      expect(where).toEqual({ id: USER_ID });
      expect(await argon2.verify(data.passwordHash, 'Nuova123!')).toBe(true);
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: USER_ID, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('token sconosciuto: 400 TOKEN_INVALID', async () => {
      expect(await errorCode(service.resetPassword(TOKEN, 'Nuova123!'))).toBe('TOKEN_INVALID');
    });

    it('token di verifica email usato per il reset: 400 TOKEN_INVALID', async () => {
      prisma.authToken.findUnique.mockResolvedValue(resetRecord({ type: 'VERIFICA_EMAIL' }));
      expect(await errorCode(service.resetPassword(TOKEN, 'Nuova123!'))).toBe('TOKEN_INVALID');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("account creato da un admin: prima si accetta l'informativa (RN-05)", async () => {
      prisma.authToken.findUnique.mockResolvedValue(resetRecord({ user: { privacyAcceptedAt: null } }));
      expect(await errorCode(service.resetPassword(TOKEN, 'Nuova123!'))).toBe('PRIVACY_NOT_ACCEPTED');
      expect(prisma.authToken.updateMany).not.toHaveBeenCalled(); // il link resta valido
      await service.resetPassword(TOKEN, 'Nuova123!', true);
      expect(prisma.user.update.mock.calls[0][0].data.privacyAcceptedAt).toBeInstanceOf(Date);
    });

    it('token già usato: 400 TOKEN_USED', async () => {
      prisma.authToken.findUnique.mockResolvedValue(resetRecord({ usedAt: new Date() }));
      expect(await errorCode(service.resetPassword(TOKEN, 'Nuova123!'))).toBe('TOKEN_USED');
    });

    it('token scaduto: 400 TOKEN_EXPIRED, la password non cambia', async () => {
      prisma.authToken.findUnique.mockResolvedValue(resetRecord({ expiresAt: new Date(Date.now() - 1000) }));
      expect(await errorCode(service.resetPassword(TOKEN, 'Nuova123!'))).toBe('TOKEN_EXPIRED');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('due richieste insieme con lo stesso token: solo la prima cambia la password', async () => {
      prisma.authToken.findUnique.mockResolvedValue(resetRecord());
      prisma.authToken.updateMany.mockResolvedValue({ count: 0 });
      expect(await errorCode(service.resetPassword(TOKEN, 'Nuova123!'))).toBe('TOKEN_USED');
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });
  });
});
