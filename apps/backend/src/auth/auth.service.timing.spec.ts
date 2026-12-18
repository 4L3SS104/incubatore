import type { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config/env.js';
import type { MailService } from '../mail/mail.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

vi.mock('argon2', async (original) => {
  const real = await original<typeof import('argon2')>();
  return { ...real, verify: vi.fn(real.verify) };
});

/** Il tempo di risposta non deve dire se un'email è registrata. */
describe('AuthService: stesso lavoro per email registrate e non', () => {
  const makeService = (prisma: object, mail: object = {}) =>
    new AuthService(
      prisma as PrismaService,
      {} as JwtService,
      {} as AppConfig,
      mail as MailService,
      {} as NotificationsService,
    );

  // Con le graffe: una funzione restituita qui verrebbe chiamata da Vitest a fine test.
  beforeEach(() => {
    vi.mocked(argon2.verify).mockClear();
  });

  it('login: la password si confronta anche se l’email non esiste', async () => {
    const service = makeService({ user: { findUnique: vi.fn().mockResolvedValue(null) } });
    await expect(service.validateLogin('nessuno@itsincom.it', 'Prova123!')).rejects.toMatchObject({ status: 401 });
    expect(argon2.verify).toHaveBeenCalledTimes(1);
    expect(vi.mocked(argon2.verify).mock.calls[0]![0]).toMatch(/^\$argon2id\$/);
  });

  it('password dimenticata: la risposta non aspetta l’invio dell’email', async () => {
    const mail = { sendResetPassword: vi.fn(() => new Promise<void>(() => undefined)) }; // invio che non finisce mai
    const service = makeService(
      {
        user: { findUnique: vi.fn().mockResolvedValue({ id: 'u1', firstName: 'Giulia', status: 'ATTIVO' }) },
        authToken: { findFirst: vi.fn().mockResolvedValue(null), updateMany: vi.fn(), create: vi.fn() },
        $transaction: vi.fn().mockResolvedValue([]),
      },
      mail,
    );
    await service.forgotPassword('giulia@itsincom.it');
    expect(mail.sendResetPassword).toHaveBeenCalledOnce();
  });
});
