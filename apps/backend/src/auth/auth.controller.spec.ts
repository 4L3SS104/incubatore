import { ForbiddenException, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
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
};

describe('AuthController · POST /api/auth/login', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: fakeAuth },
        // Guard globale attiva come nell'app vera: il login deve funzionare senza token.
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: JwtService, useValue: new JwtService() },
        { provide: APP_CONFIG, useValue: config },
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  beforeEach(() => {
    fakeAuth.calls = [];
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
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('refresh_token='));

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
    fakeAuth.error = new ForbiddenException({ code: 'ACCOUNT_SOSPESO', reason: 'Spam' });
    const res = await login({ email: 'mario@itsincom.it', password: 'Password123!' }).expect(403);
    expect(res.body).toEqual({ code: 'ACCOUNT_SOSPESO', reason: 'Spam' });
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});
