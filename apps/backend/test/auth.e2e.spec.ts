import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthController } from '../src/auth/auth.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard.js';
import { APP_CONFIG } from '../src/config/env.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup.js';

/** Rotte e validazione dei DTO di RF-01, con il service finto. */
describe('API auth (RF-01)', () => {
  let app: INestApplication;
  const auth = {
    register: vi.fn(),
    verifyEmail: vi.fn(),
    resendVerification: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      // ThrottlerModule serve alla rotta di login (RF-04), che sta nello stesso controller.
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1000 }])],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: auth },
        // Guard globale attiva come nell'app vera: le rotte di RF-01 devono funzionare senza token (@Public).
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: JwtService, useValue: new JwtService() },
        { provide: APP_CONFIG, useValue: { jwtAccessSecret: 'test' } },
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => vi.clearAllMocks());

  const valid = {
    firstName: '  Giulia ',
    lastName: 'Rossi',
    email: ' Giulia.Rossi@studenti.itsincom.it',
    password: 'Prova123!',
    acceptPrivacy: true,
  };

  it("POST /api/auth/register: 400 se l'informativa non è accettata (RN-05)", async () => {
    for (const acceptPrivacy of [undefined, false, 'true']) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...valid, acceptPrivacy })
        .expect(400);
      expect(res.body.message).toContain('PRIVACY_NOT_ACCEPTED');
    }
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('POST /api/auth/register: 201 con dati normalizzati', async () => {
    auth.register.mockResolvedValue({ email: 'giulia.rossi@studenti.itsincom.it', status: 'IN_ATTESA' });

    const res = await request(app.getHttpServer()).post('/api/auth/register').send(valid).expect(201);

    expect(res.body.status).toBe('IN_ATTESA');
    expect(auth.register).toHaveBeenCalledWith(
      expect.objectContaining({ firstName: 'Giulia', email: 'giulia.rossi@studenti.itsincom.it' }),
    );
  });

  it('POST /api/auth/register: 400 se la password è debole o manca un campo', async () => {
    // 'prova1234!': senza maiuscola (regola comune di password.rules.ts).
    for (const password of ['solalettere!', 'Prova1234', 'Pr1!', 'prova1234!']) {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...valid, password })
        .expect(400);
    }
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...valid, firstName: '   ' })
      .expect(400);
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('POST /api/auth/register: 400 se arrivano campi non previsti (es. ruolo)', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...valid, role: 'ADMIN' })
      .expect(400);
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('POST /api/auth/verify-email: 200 con lo stato', async () => {
    auth.verifyEmail.mockResolvedValue({ emailVerifiedAt: '2026-12-11T15:00:00.000Z', status: 'IN_ATTESA' });
    const token = 'a'.repeat(43);

    const res = await request(app.getHttpServer()).post('/api/auth/verify-email').send({ token }).expect(200);

    expect(res.body.status).toBe('IN_ATTESA');
    expect(auth.verifyEmail).toHaveBeenCalledWith(token);
  });

  it('POST /api/auth/resend-verification: sempre 204', async () => {
    auth.resendVerification.mockResolvedValue(undefined);
    await request(app.getHttpServer())
      .post('/api/auth/resend-verification')
      .send({ email: 'chiunque@itsincom.it' })
      .expect(204);
  });
});
