import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setupApp } from '../setup.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LOGIN_MAX_ATTEMPTS, loginThrottlerOptions } from './login-throttler.guard.js';

/** AuthService finto: il login riesce sempre, qui conta solo quante volte si può provare. */
const fakeAuth = {
  validateLogin: async () => ({ id: 'u-1', role: 'STUDENTE' }),
  issueTokens: async () => ({ accessToken: 'a', refreshToken: 'r' }),
};

describe('Limite ai tentativi di login', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([loginThrottlerOptions])],
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: fakeAuth }],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  /** Un tentativo di login; `ip` simula il client vero dietro nginx (header X-Forwarded-For). */
  const attempt = (email: string, ip = '10.0.0.1') =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email, password: 'Password123!' });

  it(`dopo ${LOGIN_MAX_ATTEMPTS} tentativi in un minuto: 429 TOO_MANY_ATTEMPTS con Retry-After`, async () => {
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) {
      expect((await attempt('uno@itsincom.it')).status).toBe(200);
    }
    const res = await attempt('uno@itsincom.it');
    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('il limite è per email: dallo stesso IP un\'altra email può ancora provare', async () => {
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) await attempt('due@itsincom.it', '10.0.0.2');
    expect((await attempt('due@itsincom.it', '10.0.0.2')).status).toBe(429);
    expect((await attempt('altra@itsincom.it', '10.0.0.2')).status).toBe(200);
  });

  it('il limite è per IP: la stessa email da un altro computer può ancora provare', async () => {
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) await attempt('tre@itsincom.it', '10.0.0.3');
    expect((await attempt('tre@itsincom.it', '10.0.0.3')).status).toBe(429);
    expect((await attempt('tre@itsincom.it', '10.0.0.99')).status).toBe(200);
  });

  it('maiuscole e spazi non aggirano il limite', async () => {
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) await attempt('quattro@itsincom.it', '10.0.0.4');
    expect((await attempt('  QUATTRO@itsincom.it ', '10.0.0.4')).status).toBe(429);
  });
});
