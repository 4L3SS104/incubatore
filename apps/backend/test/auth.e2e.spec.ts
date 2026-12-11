import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthController } from '../src/auth/auth.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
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
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: auth }],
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
  };

  it('POST /api/auth/register: 201 con dati normalizzati', async () => {
    auth.register.mockResolvedValue({ email: 'giulia.rossi@studenti.itsincom.it', status: 'IN_ATTESA' });

    const res = await request(app.getHttpServer()).post('/api/auth/register').send(valid).expect(201);

    expect(res.body.status).toBe('IN_ATTESA');
    expect(auth.register).toHaveBeenCalledWith(
      expect.objectContaining({ firstName: 'Giulia', email: 'giulia.rossi@studenti.itsincom.it' }),
    );
  });

  it('POST /api/auth/register: 400 se la password è debole o manca un campo', async () => {
    for (const password of ['solalettere!', 'Prova1234', 'Pr1!']) {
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
