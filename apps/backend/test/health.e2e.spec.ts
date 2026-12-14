import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard.js';
import { APP_CONFIG } from '../src/config/env.js';
import { HealthController } from '../src/health/health.controller.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup.js';

describe('GET /api/health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: { $queryRaw: async () => [{ '?column?': 1 }] } },
        // Guard globale attiva come nell'app vera: Docker e CI chiamano health senza token.
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: JwtService, useValue: new JwtService() },
        { provide: APP_CONFIG, useValue: { jwtAccessSecret: 'test' } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('risponde ok con la data in ISO 8601', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(new Date(res.body.time).toISOString()).toBe(res.body.time);
  });
});
