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
import { Roles } from './decorators/roles.decorator.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { RolesGuard } from './roles.guard.js';

const config = { jwtAccessSecret: 'test-access-secret', corsOrigin: 'http://localhost:5173' } as AppConfig;

/** Controller finti, esistono solo nel test. */
@Controller('prova')
class ProvaController {
  @Roles('ADMIN')
  @Get('solo-admin')
  soloAdmin() {
    return { ok: true };
  }

  @Get('tutti')
  tutti() {
    return { ok: true };
  }
}

@Roles('ADMIN')
@Controller('area-admin')
class AreaAdminController {
  @Get('utenti')
  utenti() {
    return { ok: true };
  }
}

const users: Partial<User>[] = [
  { id: 'u-admin', email: 'admin@itsincom.it', role: 'ADMIN', status: 'ATTIVO' },
  { id: 'u-studente', email: 'studente@itsincom.it', role: 'STUDENTE', status: 'ATTIVO' },
  { id: 'u-docente', email: 'docente@itsincom.it', role: 'DOCENTE', status: 'ATTIVO' },
];

describe('RolesGuard con @Roles()', () => {
  let app: INestApplication;
  const jwt = new JwtService({ secret: config.jwtAccessSecret });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProvaController, AreaAdminController],
      providers: [
        // L'ordine conta: prima chi sei (JwtAuthGuard), poi cosa puoi fare (RolesGuard).
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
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

  const getAs = async (path: string, userId: string) => {
    const token = await jwt.signAsync({ sub: userId });
    return request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`);
  };

  it('admin su una rotta @Roles(\'ADMIN\'): 200', async () => {
    expect((await getAs('/api/prova/solo-admin', 'u-admin')).status).toBe(200);
  });

  it('studente su una rotta @Roles(\'ADMIN\'): 403 PERMESSO_NEGATO', async () => {
    const res = await getAs('/api/prova/solo-admin', 'u-studente');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PERMESSO_NEGATO');
  });

  it('docente su una rotta @Roles(\'ADMIN\'): 403 (stessi permessi dello studente)', async () => {
    expect((await getAs('/api/prova/solo-admin', 'u-docente')).status).toBe(403);
  });

  it('rotta senza @Roles: basta il login, qualsiasi ruolo passa', async () => {
    expect((await getAs('/api/prova/tutti', 'u-studente')).status).toBe(200);
    expect((await getAs('/api/prova/tutti', 'u-docente')).status).toBe(200);
  });

  it('@Roles sul controller vale per tutti i suoi metodi', async () => {
    expect((await getAs('/api/area-admin/utenti', 'u-studente')).status).toBe(403);
    expect((await getAs('/api/area-admin/utenti', 'u-admin')).status).toBe(200);
  });

  it('senza token su una rotta @Roles: 401 (prima serve il login, poi il ruolo)', async () => {
    await request(app.getHttpServer()).get('/api/prova/solo-admin').expect(401);
  });
});
