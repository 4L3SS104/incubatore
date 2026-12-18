import { BadRequestException, ForbiddenException, INestApplication, UnauthorizedException } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { setupApp } from '../setup.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

const config = { jwtAccessSecret: 'test-access-secret', corsOrigin: 'http://localhost:5173' } as AppConfig;
const SEVEN_DAYS_S = 7 * 24 * 60 * 60;

/**
 * AuthService finto: la logica è già testata in auth.service.spec.ts.
 * Qui controlliamo solo il lavoro del controller: validazione, cookie, risposta HTTP.
 */
const fakeAuth = {
  calls: [] as { email: string; password: string }[],
  error: null as Error | null,
  async validateLogin(email: string, password: string) {
    this.calls.push({ email, password });
    if (this.error) throw this.error;
    return { id: 'u-1', role: 'STUDENTE' };
  },
  async issueTokens() {
    return { accessToken: 'access-di-prova', refreshToken: 'refresh-di-prova' };
  },
  refreshCalls: [] as string[],
  async refresh(token: string) {
    this.refreshCalls.push(token);
    if (this.error) throw this.error;
    return { accessToken: 'access-nuovo', refreshToken: 'refresh-nuovo' };
  },
  logoutCalls: [] as (string | undefined)[],
  async logout(token: string | undefined) {
    this.logoutCalls.push(token);
  },
  changeCalls: [] as string[][],
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    this.changeCalls.push([userId, currentPassword, newPassword]);
    if (this.error) throw this.error;
    return { accessToken: 'access-dopo-cambio', refreshToken: 'refresh-dopo-cambio' };
  },
  meCalls: [] as string[],
  async getMe(userId: string) {
    this.meCalls.push(userId);
    return {
      id: userId,
      email: 'mario@itsincom.it',
      firstName: 'Mario',
      lastName: 'Rossi',
      role: 'STUDENTE',
      status: 'ATTIVO',
      onboardingDoneAt: new Date('2026-12-02T08:30:00Z'),
      avatarUrl: null,
    };
  },
};

/** Restituisce l'header Set-Cookie del refresh token, se la risposta ne ha uno. */
function refreshCookieOf(res: request.Response) {
  return ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('refresh_token='));
}

describe('AuthController', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      // Limite alto: questi test fanno molti login di fila; il limite vero ha il suo spec.
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1000 }])],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: fakeAuth },
        // Guard globale attiva come nell'app vera: il login deve funzionare senza token.
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: JwtService, useValue: new JwtService() },
        { provide: APP_CONFIG, useValue: config },
        // La guard globale cerca l'utente del token: ne basta uno ATTIVO.
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: async ({ where }: { where: { id: string } }) =>
                where.id === 'u-1' ? { id: 'u-1', email: 'mario@itsincom.it', role: 'STUDENTE', status: 'ATTIVO' } : null,
            },
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  beforeEach(() => {
    fakeAuth.calls = [];
    fakeAuth.refreshCalls = [];
    fakeAuth.logoutCalls = [];
    fakeAuth.meCalls = [];
    fakeAuth.changeCalls = [];
    fakeAuth.error = null;
  });

  afterAll(() => app.close());

  const login = (body: object) => request(app.getHttpServer()).post('/api/auth/login').send(body);

  it('credenziali giuste: 200 con l\'access token nel body (e non il refresh)', async () => {
    const res = await login({ email: 'mario@itsincom.it', password: 'Password123!' }).expect(200);
    expect(res.body).toEqual({ accessToken: 'access-di-prova' });
  });

  it('mette il refresh token in un cookie httpOnly, Secure, SameSite=Strict, path /api/auth, 7 giorni', async () => {
    const res = await login({ email: 'mario@itsincom.it', password: 'Password123!' }).expect(200);
    const cookie = refreshCookieOf(res);

    expect(cookie).toBeDefined();
    expect(cookie).toContain('refresh_token=refresh-di-prova');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/api/auth');
    expect(cookie).toContain(`Max-Age=${SEVEN_DAYS_S}`);
  });

  it('l\'email arriva al servizio senza spazi e in minuscolo', async () => {
    await login({ email: '  Mario@ITSincom.it ', password: 'Password123!' }).expect(200);
    expect(fakeAuth.calls[0].email).toBe('mario@itsincom.it');
  });

  it('email non valida o password mancante: 400 senza chiamare il servizio', async () => {
    await login({ email: 'non-una-email', password: 'Password123!' }).expect(400);
    await login({ email: 'mario@itsincom.it' }).expect(400);
    expect(fakeAuth.calls).toHaveLength(0);
  });

  it('campi in più nel body: 400', async () => {
    await login({ email: 'mario@itsincom.it', password: 'Password123!', role: 'ADMIN' }).expect(400);
  });

  it('gli errori del servizio arrivano al client così come sono (es. account sospeso)', async () => {
    fakeAuth.error = new ForbiddenException({ code: 'ACCOUNT_SUSPENDED', reason: 'Spam' });
    const res = await login({ email: 'mario@itsincom.it', password: 'Password123!' }).expect(403);
    expect(res.body).toMatchObject({ code: 'ACCOUNT_SUSPENDED', reason: 'Spam' });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  describe('POST /api/auth/refresh', () => {
    const refresh = (cookie?: string) => {
      const req = request(app.getHttpServer()).post('/api/auth/refresh');
      return cookie ? req.set('Cookie', cookie) : req;
    };

    it('con il cookie: 200 con un nuovo access token e un nuovo cookie (rotazione)', async () => {
      const res = await refresh('refresh_token=vecchio').expect(200);
      expect(res.body).toEqual({ accessToken: 'access-nuovo' });
      expect(fakeAuth.refreshCalls).toEqual(['vecchio']);
      const cookie = refreshCookieOf(res);
      expect(cookie).toContain('refresh_token=refresh-nuovo');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Path=/api/auth');
    });

    it('senza cookie: 401 REFRESH_TOKEN_INVALID senza chiamare il servizio', async () => {
      const res = await refresh().expect(401);
      expect(res.body).toMatchObject({ code: 'REFRESH_TOKEN_INVALID' });
      expect(fakeAuth.refreshCalls).toHaveLength(0);
    });

    it('token rifiutato dal servizio: 401 e il cookie viene cancellato', async () => {
      fakeAuth.error = new UnauthorizedException({ code: 'REFRESH_TOKEN_INVALID' });
      const res = await refresh('refresh_token=rubato').expect(401);
      expect(res.body).toMatchObject({ code: 'REFRESH_TOKEN_INVALID' });
      const cookie = refreshCookieOf(res);
      expect(cookie).toMatch(/^refresh_token=;/);
      expect(cookie).toContain('Expires=Thu, 01 Jan 1970');
      expect(cookie).toContain('Path=/api/auth');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('con il cookie: 204, revoca il token e cancella il cookie', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', 'refresh_token=sessione-pc')
        .expect(204);
      expect(fakeAuth.logoutCalls).toEqual(['sessione-pc']);
      const cookie = refreshCookieOf(res);
      expect(cookie).toMatch(/^refresh_token=;/);
      expect(cookie).toContain('Expires=Thu, 01 Jan 1970');
      expect(cookie).toContain('Path=/api/auth');
    });

    it('senza cookie: 204 lo stesso (il logout riesce sempre)', async () => {
      await request(app.getHttpServer()).post('/api/auth/logout').expect(204);
      expect(fakeAuth.logoutCalls).toEqual([undefined]);
    });
  });

  describe('GET /api/auth/me', () => {
    it('senza token: 401 (rotta protetta)', async () => {
      await request(app.getHttpServer()).get('/api/auth/me').expect(401);
      expect(fakeAuth.meCalls).toHaveLength(0);
    });

    it('con il token: 200 con l\'utente del token e le date in ISO 8601 UTC', async () => {
      const token = await new JwtService().signAsync({ sub: 'u-1' }, { secret: config.jwtAccessSecret });
      const res = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(fakeAuth.meCalls).toEqual(['u-1']);
      expect(res.body).toMatchObject({ id: 'u-1', role: 'STUDENTE', status: 'ATTIVO' });
      expect(res.body.onboardingDoneAt).toBe('2026-12-02T08:30:00.000Z');
    });
  });

  describe('POST /api/auth/change-password', () => {
    const changePassword = async (body: object, withToken = true) => {
      const req = request(app.getHttpServer()).post('/api/auth/change-password').send(body);
      if (!withToken) return req;
      const token = await new JwtService().signAsync({ sub: 'u-1' }, { secret: config.jwtAccessSecret });
      return req.set('Authorization', `Bearer ${token}`);
    };

    it('senza token: 401 (rotta protetta)', async () => {
      const res = await changePassword({ currentPassword: 'Demo123!', newPassword: 'NuovaPass1!' }, false);
      expect(res.status).toBe(401);
    });

    it('nuova password debole: 400 PASSWORD_TOO_WEAK senza chiamare il servizio', async () => {
      const res = await changePassword({ currentPassword: 'Demo123!', newPassword: 'debole' });
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('PASSWORD_TOO_WEAK');
      expect(fakeAuth.changeCalls).toHaveLength(0);
    });

    it('password attuale mancante: 400', async () => {
      expect((await changePassword({ newPassword: 'NuovaPass1!' })).status).toBe(400);
    });

    it('ok: 200 con il nuovo access token e il nuovo cookie; il servizio riceve l\'id dal token', async () => {
      const res = await changePassword({ currentPassword: 'Demo123!', newPassword: 'NuovaPass1!' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ accessToken: 'access-dopo-cambio' });
      expect(refreshCookieOf(res)).toContain('refresh_token=refresh-dopo-cambio');
      expect(fakeAuth.changeCalls).toEqual([['u-1', 'Demo123!', 'NuovaPass1!']]);
    });

    it('password attuale sbagliata: l\'errore 400 del servizio arriva al client', async () => {
      fakeAuth.error = new BadRequestException({ code: 'CURRENT_PASSWORD_WRONG' });
      const res = await changePassword({ currentPassword: 'Sbagliata1!', newPassword: 'NuovaPass1!' });
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ code: 'CURRENT_PASSWORD_WRONG' });
    });
  });
});
