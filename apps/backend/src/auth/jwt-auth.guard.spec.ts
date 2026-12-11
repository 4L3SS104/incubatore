import { Controller, Get, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { User } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { setupApp } from '../setup.js';
import { CurrentUser, type AuthUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

const config = { jwtAccessSecret: 'test-access-secret', corsOrigin: 'http://localhost:5173' } as AppConfig;

/** Controller finto, esiste solo nel test: una rotta pubblica e una protetta. */
@Controller('prova')
class ProvaController {
  @Public()
  @Get('pubblica')
  pubblica() {
    return { ok: true };
  }

  @Get('io')
  io(@CurrentUser() user: AuthUser) {
    return user;
  }
}

const users: Partial<User>[] = [
  { id: 'u-attivo', email: 'attivo@itsincom.it', role: 'STUDENTE', status: 'ATTIVO', passwordHash: 'hash-segreto' },
  { id: 'u-sospeso', email: 'sospeso@itsincom.it', role: 'STUDENTE', status: 'SOSPESO', passwordHash: 'x' },
  { id: 'u-promosso', email: 'promosso@itsincom.it', role: 'ADMIN', status: 'ATTIVO', passwordHash: 'x' },
];

describe('JwtAuthGuard (guard globale)', () => {
  let app: INestApplication;
  const jwt = new JwtService({ secret: config.jwtAccessSecret });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProvaController],
      providers: [
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: JwtService, useValue: jwt },
        { provide: APP_CONFIG, useValue: config },
        {
          provide: PrismaService,
          useValue: {
            user: { findUnique: async ({ where }: { where: { id: string } }) => users.find((u) => u.id === where.id) ?? null },
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  const get = (path: string, token?: string) => {
    const req = request(app.getHttpServer()).get(path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it('rotta con @Public(): si apre senza token', async () => {
    await get('/api/prova/pubblica').expect(200, { ok: true });
  });

  it('rotta protetta senza token: 401 NON_AUTENTICATO', async () => {
    const res = await get('/api/prova/io').expect(401);
    expect(res.body.code).toBe('NON_AUTENTICATO');
  });

  it('token firmato con un altro segreto: 401', async () => {
    const fake = await new JwtService({ secret: 'segreto-sbagliato' }).signAsync({ sub: 'u-attivo', role: 'ADMIN' });
    const res = await get('/api/prova/io', fake).expect(401);
    expect(res.body.code).toBe('NON_AUTENTICATO');
  });

  it('token scaduto: 401', async () => {
    const expired = await jwt.signAsync({ sub: 'u-attivo', role: 'STUDENTE', exp: Math.floor(Date.now() / 1000) - 10 });
    await get('/api/prova/io', expired).expect(401);
  });

  it('token valido: @CurrentUser() riceve id, email e ruolo, mai l\'hash della password', async () => {
    const token = await jwt.signAsync({ sub: 'u-attivo', role: 'STUDENTE' });
    const res = await get('/api/prova/io', token).expect(200);
    expect(res.body).toEqual({ id: 'u-attivo', email: 'attivo@itsincom.it', role: 'STUDENTE' });
  });

  it('utente sospeso dopo il login: il token è ancora valido ma la guard lo blocca subito', async () => {
    const token = await jwt.signAsync({ sub: 'u-sospeso', role: 'STUDENTE' });
    await get('/api/prova/io', token).expect(401);
  });

  it('il ruolo arriva dal DB, non dal token: un cambio di ruolo vale subito', async () => {
    const token = await jwt.signAsync({ sub: 'u-promosso', role: 'STUDENTE' });
    const res = await get('/api/prova/io', token).expect(200);
    expect(res.body.role).toBe('ADMIN');
  });
});
