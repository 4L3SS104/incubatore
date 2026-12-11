import { HttpException } from '@nestjs/common';
import type { User } from '@prisma/client';
import * as argon2 from 'argon2';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

const PASSWORD = 'Password123!';
let passwordHash: string;

/** Utente di prova: di base è ATTIVO con email verificata; ogni test cambia solo quello che gli serve. */
function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'mario.rossi@studenti.itsincom.it',
    passwordHash,
    firstName: 'Mario',
    lastName: 'Rossi',
    role: 'STUDENTE',
    status: 'ATTIVO',
    statusReason: null,
    emailVerifiedAt: new Date('2026-12-01T10:00:00Z'),
    bio: null,
    avatarPath: null,
    profileHiddenAt: null,
    studyPathId: null,
    onboardingDoneAt: null,
    availability: 'DA_AGGIORNARE',
    availableUntil: null,
    hoursPerWeek: null,
    availabilityPurposes: [],
    createdAt: new Date('2026-12-01T09:00:00Z'),
    updatedAt: new Date('2026-12-01T09:00:00Z'),
    ...overrides,
  };
}

/** Finto PrismaService: cerca l'utente per email in una lista in memoria, senza database. */
function makeService(users: User[]) {
  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { email: string } }) =>
        users.find((u) => u.email === where.email) ?? null,
    },
  } as unknown as PrismaService;
  return new AuthService(prisma);
}

/** Esegue la funzione e restituisce l'errore HTTP lanciato (stato + corpo). */
async function catchHttpError(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    if (err instanceof HttpException) return { status: err.getStatus(), body: err.getResponse() };
    throw err;
  }
  throw new Error('Mi aspettavo un errore HTTP, ma la funzione non ha lanciato nulla');
}

describe('AuthService.validateLogin', () => {
  beforeAll(async () => {
    passwordHash = await argon2.hash(PASSWORD);
  });

  it('restituisce l\'utente se le credenziali sono giuste e l\'account è ATTIVO', async () => {
    const user = makeUser();
    const result = await makeService([user]).validateLogin(user.email, PASSWORD);
    expect(result.id).toBe(user.id);
  });

  it('email inesistente: 401 CREDENZIALI_ERRATE', async () => {
    const err = await catchHttpError(() => makeService([]).validateLogin('nessuno@itsincom.it', PASSWORD));
    expect(err).toEqual({ status: 401, body: { code: 'CREDENZIALI_ERRATE' } });
  });

  it('password sbagliata: stesso errore dell\'email inesistente (non si scopre se l\'email esiste)', async () => {
    const user = makeUser();
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, 'sbagliata'));
    expect(err).toEqual({ status: 401, body: { code: 'CREDENZIALI_ERRATE' } });
  });

  it('password sbagliata su un account sospeso: non rivela lo stato', async () => {
    const user = makeUser({ status: 'SOSPESO', statusReason: 'Spam' });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, 'sbagliata'));
    expect(err).toEqual({ status: 401, body: { code: 'CREDENZIALI_ERRATE' } });
  });

  it('account RIFIUTATO: 403 con il motivo', async () => {
    const user = makeUser({ status: 'RIFIUTATO', statusReason: 'Non sei iscritto all\'ITS' });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, PASSWORD));
    expect(err).toEqual({ status: 403, body: { code: 'ACCOUNT_RIFIUTATO', reason: 'Non sei iscritto all\'ITS' } });
  });

  it('account SOSPESO: 403 con il motivo', async () => {
    const user = makeUser({ status: 'SOSPESO', statusReason: 'Spam nei messaggi' });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, PASSWORD));
    expect(err).toEqual({ status: 403, body: { code: 'ACCOUNT_SOSPESO', reason: 'Spam nei messaggi' } });
  });

  it('email non ancora verificata: 403 EMAIL_NON_VERIFICATA', async () => {
    const user = makeUser({ status: 'IN_ATTESA', emailVerifiedAt: null });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, PASSWORD));
    expect(err).toEqual({ status: 403, body: { code: 'EMAIL_NON_VERIFICATA' } });
  });

  it('email verificata ma in attesa dell\'admin: 403 ACCOUNT_IN_ATTESA', async () => {
    const user = makeUser({ status: 'IN_ATTESA' });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, PASSWORD));
    expect(err).toEqual({ status: 403, body: { code: 'ACCOUNT_IN_ATTESA' } });
  });
});
