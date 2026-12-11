import { HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import * as argon2 from 'argon2';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../config/env.js';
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

const config = {
  jwtAccessSecret: 'test-access-secret',
  jwtRefreshSecret: 'test-refresh-secret',
} as AppConfig;

type SavedRefreshToken = { userId: string; tokenHash: string; expiresAt: Date };

/**
 * Finto PrismaService: utenti e refresh token in liste in memoria, senza database.
 * `savedTokens` permette al test di vedere cosa il servizio ha salvato.
 */
function makeService(users: User[]) {
  const savedTokens: SavedRefreshToken[] = [];
  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { email: string } }) =>
        users.find((u) => u.email === where.email) ?? null,
    },
    refreshToken: {
      create: async ({ data }: { data: SavedRefreshToken }) => {
        savedTokens.push(data);
        return data;
      },
    },
  } as unknown as PrismaService;
  const jwt = new JwtService({ secret: config.jwtAccessSecret });
  return Object.assign(new AuthService(prisma, jwt, config), { savedTokens });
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

describe('AuthService.issueTokens', () => {
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  it('crea un access token JWT con id e ruolo, valido 15 minuti', async () => {
    const user = makeUser({ role: 'DOCENTE' });
    const { accessToken } = await makeService([user]).issueTokens(user);

    const payload = await new JwtService().verifyAsync(accessToken, { secret: config.jwtAccessSecret });
    expect(payload.sub).toBe(user.id);
    expect(payload.role).toBe('DOCENTE');
    expect(payload.exp - payload.iat).toBe(15 * 60);
  });

  it('crea un refresh token casuale e lungo, diverso a ogni chiamata', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const first = await service.issueTokens(user);
    const second = await service.issueTokens(user);

    expect(first.refreshToken.length).toBeGreaterThanOrEqual(43); // 32 byte in base64url
    expect(first.refreshToken).not.toBe(second.refreshToken);
  });

  it('salva nel DB solo l\'hash del refresh token, con scadenza a 7 giorni', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const { refreshToken } = await service.issueTokens(user);

    expect(service.savedTokens).toHaveLength(1);
    const saved = service.savedTokens[0];
    expect(saved.userId).toBe(user.id);
    expect(saved.tokenHash).not.toContain(refreshToken);
    expect(saved.tokenHash).toBe(service.hashRefreshToken(refreshToken));

    const msUntilExpiry = saved.expiresAt.getTime() - Date.now();
    expect(msUntilExpiry).toBeGreaterThan(SEVEN_DAYS_MS - 5000);
    expect(msUntilExpiry).toBeLessThanOrEqual(SEVEN_DAYS_MS);
  });

  it('l\'hash dipende dal segreto: senza JWT_REFRESH_SECRET non si può ricalcolare', () => {
    const service = makeService([]);
    const other = new AuthService({} as PrismaService, new JwtService(), { ...config, jwtRefreshSecret: 'altro' });
    expect(service.hashRefreshToken('abc')).not.toBe(other.hashRefreshToken('abc'));
  });
});
