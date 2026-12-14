import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard.js';
import { RolesGuard } from '../src/auth/roles.guard.js';
import { AdminCatalogController } from '../src/catalog/admin-catalog.controller.js';
import { CatalogAdminService } from '../src/catalog/catalog-admin.service.js';
import { CatalogService } from '../src/catalog/catalog.service.js';
import { SkillProposalsService } from '../src/catalog/skill-proposals.service.js';
import { SkillsController } from '../src/catalog/skills.controller.js';
import { StudyPathsController } from '../src/catalog/study-paths.controller.js';
import { APP_CONFIG } from '../src/config/env.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup.js';

const SECRET = 'test-access-secret';

/**
 * Rotte di RF-05 con le guard vere di RF-04 (JwtAuthGuard + RolesGuard):
 * il backend, non il frontend, decide chi entra nell'area admin del catalogo.
 */
describe('API catalogo · permessi con le guard di RF-04', () => {
  let app: INestApplication;
  const jwt = new JwtService();
  const users = [
    { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'admin@itsincom.it', role: 'ADMIN', status: 'ATTIVO' },
    { id: '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE', status: 'ATTIVO' },
    { id: '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e', email: 'luca@studenti.itsincom.it', role: 'STUDENTE', status: 'SOSPESO' },
  ];
  const [admin, studente, sospeso] = users;
  const prisma = {
    user: { findUnique: vi.fn(async ({ where }: { where: { id: string } }) => users.find((u) => u.id === where.id) ?? null) },
  };
  const catalog = { listActiveStudyPaths: vi.fn(), listActiveSkillAreas: vi.fn(), listSelectableSkills: vi.fn() };
  const catalogAdmin = { listEntries: vi.fn(), createEntry: vi.fn(), updateEntry: vi.fn(), listSkills: vi.fn(), createSkill: vi.fn(), updateSkill: vi.fn() };
  const proposals = { propose: vi.fn(), listPending: vi.fn(), countPending: vi.fn(), approve: vi.fn(), reject: vi.fn() };

  const tokenFor = (user: { id: string; role: string }) =>
    jwt.signAsync({ sub: user.id, role: user.role }, { secret: SECRET, expiresIn: '15m' });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [StudyPathsController, SkillsController, AdminCatalogController],
      providers: [
        { provide: CatalogService, useValue: catalog },
        { provide: CatalogAdminService, useValue: catalogAdmin },
        { provide: SkillProposalsService, useValue: proposals },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: JwtService, useValue: jwt },
        { provide: APP_CONFIG, useValue: { jwtAccessSecret: SECRET } },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    for (const fn of [...Object.values(catalog), ...Object.values(catalogAdmin), ...Object.values(proposals)]) {
      fn.mockReset().mockResolvedValue([]);
    }
    proposals.countPending.mockResolvedValue({ count: 0 });
  });

  const http = () => request(app.getHttpServer());

  it('i percorsi di studio si leggono senza login (pagina Registrati)', async () => {
    await http().get('/api/study-paths').expect(200);
  });

  it('senza token: 401 UNAUTHENTICATED, anche sulle competenze', async () => {
    const res = await http().get('/api/admin/skills').expect(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
    await http().get('/api/skills').expect(401);
  });

  it("uno studente non entra nell'area admin del catalogo: 403 FORBIDDEN, il service non viene chiamato", async () => {
    const token = await tokenFor(studente);
    const res = await http().get('/api/admin/skills').set('Authorization', `Bearer ${token}`).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
    await http()
      .post('/api/admin/study-paths')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cybersecurity' })
      .expect(403);
    expect(catalogAdmin.listSkills).not.toHaveBeenCalled();
    expect(catalogAdmin.createEntry).not.toHaveBeenCalled();
  });

  it("l'admin entra nell'area admin del catalogo", async () => {
    const token = await tokenFor(admin);
    await http().get('/api/admin/skills').set('Authorization', `Bearer ${token}`).expect(200);
    expect(catalogAdmin.listSkills).toHaveBeenCalled();
  });

  it('uno studente legge il catalogo attivo', async () => {
    const token = await tokenFor(studente);
    await http().get('/api/skills').set('Authorization', `Bearer ${token}`).expect(200);
  });

  it('account sospeso dopo il login: il token non vale più (401)', async () => {
    const token = await tokenFor(sospeso);
    await http().get('/api/skills').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it("il ruolo si legge dal DB, non dal token: un token con role ADMIN falso non apre l'area admin", async () => {
    const forged = await jwt.signAsync({ sub: studente.id, role: 'ADMIN' }, { secret: SECRET, expiresIn: '15m' });
    await http().get('/api/admin/skills').set('Authorization', `Bearer ${forged}`).expect(403);
  });
});
