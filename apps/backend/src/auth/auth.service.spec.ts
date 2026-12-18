import { HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import * as argon2 from 'argon2';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../config/env.js';
import type { MailService } from '../mail/mail.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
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
    studyYear: null,
    onboardingDoneAt: null,
  privacyAcceptedAt: null,
    availability: 'DA_AGGIORNARE',
    availableUntil: null,
    hoursPerWeek: null,
    availabilityPurposes: [],
    contributionTypes: [],
    createdAt: new Date('2026-12-01T09:00:00Z'),
    updatedAt: new Date('2026-12-01T09:00:00Z'),
    ...overrides,
  };
}

const config = {
  jwtAccessSecret: 'test-access-secret',
  jwtRefreshSecret: 'test-refresh-secret',
} as AppConfig;

type SavedRefreshToken = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
};

/**
 * Finto PrismaService: utenti e refresh token in liste in memoria, senza database.
 * `savedTokens` permette al test di vedere (e cambiare) cosa il servizio ha salvato.
 */
function makeService(users: User[]) {
  const savedTokens: SavedRefreshToken[] = [];
  const prisma = {
    user: {
      // Cerca per email (login) o per id (me).
      findUnique: async ({ where }: { where: { email?: string; id?: string } }) =>
        users.find((u) => (where.id ? u.id === where.id : u.email === where.email)) ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Partial<User> }) =>
        Object.assign(users.find((u) => u.id === where.id)!, data),
    },
    refreshToken: {
      create: async ({ data }: { data: Pick<SavedRefreshToken, 'userId' | 'tokenHash' | 'expiresAt'> }) => {
        const record = { id: `token-${savedTokens.length + 1}`, revokedAt: null, replacedById: null, ...data };
        savedTokens.push(record);
        return record;
      },
      findUnique: async ({ where }: { where: { tokenHash: string } }) => {
        const record = savedTokens.find((t) => t.tokenHash === where.tokenHash);
        return record ? { ...record, user: users.find((u) => u.id === record.userId)! } : null;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<SavedRefreshToken> }) => {
        const record = savedTokens.find((t) => t.id === where.id)!;
        return Object.assign(record, data);
      },
      // Filtra per `userId` o `tokenHash` (quelli presenti), sempre solo tra i token non revocati.
      updateMany: async ({
        where,
        data,
      }: {
        where: { userId?: string; tokenHash?: string; revokedAt: null };
        data: Partial<SavedRefreshToken>;
      }) => {
        const records = savedTokens.filter(
          (t) =>
            t.revokedAt === null &&
            (where.userId === undefined || t.userId === where.userId) &&
            (where.tokenHash === undefined || t.tokenHash === where.tokenHash),
        );
        records.forEach((t) => Object.assign(t, data));
        return { count: records.length };
      },
    },
  } as unknown as PrismaService;
  const jwt = new JwtService({ secret: config.jwtAccessSecret });
  // MailService serve solo alla registrazione (RF-01, altro spec): qui un oggetto vuoto.
  return Object.assign(new AuthService(prisma, jwt, config, {} as MailService, {} as NotificationsService), { savedTokens });
}

/**
 * Esegue la funzione e restituisce l'errore HTTP lanciato: stato, codice e (se c'è) motivo.
 * Il corpo completo è `{ statusCode, code, message, reason? }` (vedi `common/api-error.ts`).
 */
async function catchHttpError(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    if (err instanceof HttpException) {
      const body = err.getResponse() as { statusCode?: number; code?: string; message?: string; reason?: string };
      // statusCode e message devono esserci sempre: il formato è quello condiviso con RF-01.
      expect(body.statusCode).toBe(err.getStatus());
      expect(typeof body.message).toBe('string');
      return { status: err.getStatus(), code: body.code, reason: body.reason };
    }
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

  it('email inesistente: 401 INVALID_CREDENTIALS', async () => {
    const err = await catchHttpError(() => makeService([]).validateLogin('nessuno@itsincom.it', PASSWORD));
    expect(err).toEqual({ status: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('password sbagliata: stesso errore dell\'email inesistente (non si scopre se l\'email esiste)', async () => {
    const user = makeUser();
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, 'sbagliata'));
    expect(err).toEqual({ status: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('password sbagliata su un account sospeso: non rivela lo stato', async () => {
    const user = makeUser({ status: 'SOSPESO', statusReason: 'Spam' });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, 'sbagliata'));
    expect(err).toEqual({ status: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('account RIFIUTATO: 403 con il motivo', async () => {
    const user = makeUser({ status: 'RIFIUTATO', statusReason: 'Non sei iscritto all\'ITS' });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, PASSWORD));
    expect(err).toEqual({ status: 403, code: 'ACCOUNT_REJECTED', reason: 'Non sei iscritto all\'ITS' });
  });

  it('account SOSPESO: 403 con il motivo', async () => {
    const user = makeUser({ status: 'SOSPESO', statusReason: 'Spam nei messaggi' });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, PASSWORD));
    expect(err).toEqual({ status: 403, code: 'ACCOUNT_SUSPENDED', reason: 'Spam nei messaggi' });
  });

  it('email non ancora verificata: 403 EMAIL_NOT_VERIFIED', async () => {
    const user = makeUser({ status: 'IN_ATTESA', emailVerifiedAt: null });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, PASSWORD));
    expect(err).toEqual({ status: 403, code: 'EMAIL_NOT_VERIFIED' });
  });

  it('email verificata ma in attesa dell\'admin: 403 ACCOUNT_PENDING', async () => {
    const user = makeUser({ status: 'IN_ATTESA' });
    const err = await catchHttpError(() => makeService([user]).validateLogin(user.email, PASSWORD));
    expect(err).toEqual({ status: 403, code: 'ACCOUNT_PENDING' });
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
    const other = new AuthService({} as PrismaService, new JwtService(), { ...config, jwtRefreshSecret: 'altro' }, {} as MailService, {} as NotificationsService);
    expect(service.hashRefreshToken('abc')).not.toBe(other.hashRefreshToken('abc'));
  });
});

describe('AuthService.refresh', () => {
  it('ruota il token: restituisce una coppia nuova e segna il vecchio come sostituito', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const first = await service.issueTokens(user);

    const second = await service.refresh(first.refreshToken);

    expect(second.refreshToken).not.toBe(first.refreshToken);
    const payload = await new JwtService().verifyAsync(second.accessToken, { secret: config.jwtAccessSecret });
    expect(payload.sub).toBe(user.id);

    const [oldRecord, newRecord] = service.savedTokens;
    expect(oldRecord.revokedAt).toBeInstanceOf(Date);
    expect(oldRecord.replacedById).toBe(newRecord.id);
    expect(newRecord.revokedAt).toBeNull();
  });

  it('token sconosciuto: 401 REFRESH_TOKEN_INVALID', async () => {
    const err = await catchHttpError(() => makeService([]).refresh('token-inventato'));
    expect(err).toEqual({ status: 401, code: 'REFRESH_TOKEN_INVALID' });
  });

  it('token scaduto: 401 REFRESH_TOKEN_INVALID', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const { refreshToken } = await service.issueTokens(user);
    service.savedTokens[0].expiresAt = new Date(Date.now() - 1000);

    const err = await catchHttpError(() => service.refresh(refreshToken));
    expect(err).toEqual({ status: 401, code: 'REFRESH_TOKEN_INVALID' });
  });

  it('riuso di un token già ruotato (furto): 401 e revoca di tutte le sessioni dell\'utente', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const stolen = await service.issueTokens(user);
    await service.issueTokens(user); // un'altra sessione, es. dal telefono
    await service.refresh(stolen.refreshToken); // l'utente vero ruota il token

    const err = await catchHttpError(() => service.refresh(stolen.refreshToken)); // il ladro lo riusa
    expect(err).toEqual({ status: 401, code: 'REFRESH_TOKEN_INVALID' });
    expect(service.savedTokens.every((t) => t.revokedAt !== null)).toBe(true);
  });

  it('token revocato dal logout: 401, ma le altre sessioni restano valide', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const loggedOut = await service.issueTokens(user);
    await service.issueTokens(user);
    service.savedTokens[0].revokedAt = new Date(); // logout: revocato senza sostituto

    const err = await catchHttpError(() => service.refresh(loggedOut.refreshToken));
    expect(err).toEqual({ status: 401, code: 'REFRESH_TOKEN_INVALID' });
    expect(service.savedTokens[1].revokedAt).toBeNull();
  });

  it('utente sospeso dopo il login: 401 REFRESH_TOKEN_INVALID', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const { refreshToken } = await service.issueTokens(user);
    user.status = 'SOSPESO';

    const err = await catchHttpError(() => service.refresh(refreshToken));
    expect(err).toEqual({ status: 401, code: 'REFRESH_TOKEN_INVALID' });
  });
});

describe('AuthService.logout', () => {
  it('revoca il token senza sostituto: dopo il logout il refresh non funziona più', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const { refreshToken } = await service.issueTokens(user);

    await service.logout(refreshToken);

    expect(service.savedTokens[0].revokedAt).toBeInstanceOf(Date);
    expect(service.savedTokens[0].replacedById).toBeNull();
    const err = await catchHttpError(() => service.refresh(refreshToken));
    expect(err).toEqual({ status: 401, code: 'REFRESH_TOKEN_INVALID' });
  });

  it('chiude solo la sessione corrente: le altre restano valide', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const pc = await service.issueTokens(user);
    const phone = await service.issueTokens(user);

    await service.logout(pc.refreshToken);

    await expect(service.refresh(phone.refreshToken)).resolves.toHaveProperty('accessToken');
  });

  it('token sconosciuto, già revocato o assente: nessun errore (il logout riesce sempre)', async () => {
    const user = makeUser();
    const service = makeService([user]);
    const { refreshToken } = await service.issueTokens(user);
    await service.logout(refreshToken);
    const firstRevokedAt = service.savedTokens[0].revokedAt;

    await expect(service.logout('token-inventato')).resolves.toBeUndefined();
    await expect(service.logout(refreshToken)).resolves.toBeUndefined();
    await expect(service.logout(undefined)).resolves.toBeUndefined();
    expect(service.savedTokens[0].revokedAt).toBe(firstRevokedAt); // la data del primo logout non cambia
  });
});

describe('AuthService.getMe', () => {
  it('restituisce solo i dati che servono al frontend, mai l\'hash della password', async () => {
    const onboardingDoneAt = new Date('2026-12-02T08:30:00Z');
    const user = makeUser({ role: 'DOCENTE', onboardingDoneAt });

    const me = await makeService([user]).getMe(user.id);

    expect(me).toEqual({
      id: user.id,
      email: user.email,
      firstName: 'Mario',
      lastName: 'Rossi',
      role: 'DOCENTE',
      status: 'ATTIVO',
      onboardingDoneAt,
      avatarUrl: null,
    });
  });

  it('con una foto profilo: avatarUrl per la barra in alto, null se il profilo è nascosto', async () => {
    const user = makeUser({ avatarPath: 'avatars/foto-1.webp' });
    expect((await makeService([user]).getMe(user.id)).avatarUrl).toContain(`/api/users/${user.id}/avatar?v=foto-1&exp=`);

    const hidden = makeUser({ avatarPath: 'avatars/foto-1.webp', profileHiddenAt: new Date() });
    expect((await makeService([hidden]).getMe(hidden.id)).avatarUrl).toBeNull();
  });

  it('onboarding non fatto: onboardingDoneAt è null (il frontend manda all\'onboarding)', async () => {
    const user = makeUser();
    expect((await makeService([user]).getMe(user.id)).onboardingDoneAt).toBeNull();
  });

  it('utente non trovato (es. cancellato nel frattempo): 401 UNAUTHENTICATED', async () => {
    const err = await catchHttpError(() => makeService([]).getMe('id-inesistente'));
    expect(err).toEqual({ status: 401, code: 'UNAUTHENTICATED' });
  });
});

describe('AuthService.changePassword', () => {
  const NEW_PASSWORD = 'NuovaPass1!';

  it('password attuale sbagliata: 400 CURRENT_PASSWORD_WRONG, nulla cambia', async () => {
    const user = makeUser();
    const service = makeService([user]);
    await service.issueTokens(user);

    const err = await catchHttpError(() => service.changePassword(user.id, 'sbagliata', NEW_PASSWORD));

    expect(err).toEqual({ status: 400, code: 'CURRENT_PASSWORD_WRONG' });
    expect(user.passwordHash).toBe(passwordHash);
    expect(service.savedTokens[0].revokedAt).toBeNull();
  });

  it('salva il nuovo hash: la nuova password funziona, la vecchia no', async () => {
    const user = makeUser();
    const service = makeService([user]);

    await service.changePassword(user.id, PASSWORD, NEW_PASSWORD);

    expect(await argon2.verify(user.passwordHash, NEW_PASSWORD)).toBe(true);
    expect(await argon2.verify(user.passwordHash, PASSWORD)).toBe(false);
  });

  it('chiude tutte le sessioni e ne apre una nuova solo per questo dispositivo', async () => {
    const user = makeUser();
    const service = makeService([user]);
    await service.issueTokens(user); // PC
    await service.issueTokens(user); // telefono

    const tokens = await service.changePassword(user.id, PASSWORD, NEW_PASSWORD);

    const active = service.savedTokens.filter((t) => t.revokedAt === null);
    expect(active).toHaveLength(1);
    expect(active[0].tokenHash).toBe(service.hashRefreshToken(tokens.refreshToken));
    expect(tokens.accessToken).toBeTruthy();
  });
});
