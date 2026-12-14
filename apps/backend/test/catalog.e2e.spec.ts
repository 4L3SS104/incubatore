import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../src/auth/decorators/public.decorator.js';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { AdminCatalogController } from '../src/catalog/admin-catalog.controller.js';
import { CatalogAdminService } from '../src/catalog/catalog-admin.service.js';
import { CatalogService } from '../src/catalog/catalog.service.js';
import { SkillProposalsService } from '../src/catalog/skill-proposals.service.js';
import { SkillsController } from '../src/catalog/skills.controller.js';
import { StudyPathsController } from '../src/catalog/study-paths.controller.js';
import { setupApp } from '../src/setup.js';

/**
 * Rotte di RF-05 con i service finti. L'utente loggato lo mette un middleware
 * (al posto di JwtAuthGuard): qui si provano rotte, DTO e permessi dichiarati.
 * Le guard vere di RF-04 sono provate in `catalog-permissions.e2e.spec.ts`.
 */
describe('API catalogo (RF-05)', () => {
  let app: INestApplication;
  const user = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'admin@itsincom.it', role: 'ADMIN' };
  const id = '6f1c1d3a-1b2c-4d5e-8f90-1234567890ab';
  const catalog = { listActiveStudyPaths: vi.fn(), listActiveSkillAreas: vi.fn(), listSelectableSkills: vi.fn() };
  const admin = {
    listEntries: vi.fn(),
    createEntry: vi.fn(),
    updateEntry: vi.fn(),
    listSkills: vi.fn(),
    createSkill: vi.fn(),
    updateSkill: vi.fn(),
  };
  const proposals = { propose: vi.fn(), listPending: vi.fn(), countPending: vi.fn(), approve: vi.fn(), reject: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [StudyPathsController, SkillsController, AdminCatalogController],
      providers: [
        { provide: CatalogService, useValue: catalog },
        { provide: CatalogAdminService, useValue: admin },
        { provide: SkillProposalsService, useValue: proposals },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((req: Request & { user?: unknown }, _res: Response, next: NextFunction) => {
      req.user = user;
      next();
    });
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    vi.clearAllMocks();
    for (const fn of [...Object.values(catalog), ...Object.values(admin), ...Object.values(proposals)]) {
      fn.mockResolvedValue([]);
    }
  });

  const http = () => request(app.getHttpServer());

  describe('permessi dichiarati', () => {
    it("tutta l'area admin del catalogo è solo per ADMIN", () => {
      expect(Reflect.getMetadata(ROLES_KEY, AdminCatalogController)).toEqual(['ADMIN']);
    });

    it('i percorsi di studio sono pubblici (pagina Registrati), aree e competenze no', () => {
      const proto = (c: object) => (c as { prototype: Record<string, object> }).prototype;
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto(StudyPathsController).list)).toBe(true);
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto(SkillsController).listSkills)).toBeUndefined();
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto(SkillsController).propose)).toBeUndefined();
    });

    it('non esiste nessuna rotta che cancella', async () => {
      await http().delete(`/api/admin/skills/${id}`).expect(404);
      await http().delete(`/api/admin/study-paths/${id}`).expect(404);
      await http().delete(`/api/admin/skill-areas/${id}`).expect(404);
    });
  });

  describe('utente', () => {
    it('GET /api/skills passa i filtri', async () => {
      await http().get(`/api/skills?areaId=${id}&q=%20vu%20`).expect(200);
      expect(catalog.listSelectableSkills).toHaveBeenCalledWith({ areaId: id, q: 'vu' });
    });

    it('POST /api/skills/proposals: proposta a nome di chi è loggato, nome ripulito', async () => {
      await http().post('/api/skills/proposals').send({ name: '  Svelte   Kit ', areaId: id }).expect(201);
      expect(proposals.propose).toHaveBeenCalledWith(user.id, { name: 'Svelte Kit', areaId: id });
    });

    it('POST /api/skills/proposals: 400 senza nome o con area non valida', async () => {
      await http().post('/api/skills/proposals').send({ name: '   ', areaId: id }).expect(400);
      await http().post('/api/skills/proposals').send({ name: 'Svelte', areaId: 'abc' }).expect(400);
      expect(proposals.propose).not.toHaveBeenCalled();
    });
  });

  describe('admin', () => {
    it("crea e modifica percorsi e aree con l'id dell'admin", async () => {
      await http().post('/api/admin/study-paths').send({ name: 'Data Analyst' }).expect(201);
      expect(admin.createEntry).toHaveBeenCalledWith(user.id, 'study_path', 'Data Analyst');

      await http().patch(`/api/admin/skill-areas/${id}`).send({ active: false }).expect(200);
      expect(admin.updateEntry).toHaveBeenCalledWith(user.id, 'skill_area', id, { active: false });
    });

    it('PATCH con id non UUID o campi non previsti: 400', async () => {
      await http().patch('/api/admin/study-paths/abc').send({ active: false }).expect(400);
      await http().patch(`/api/admin/skills/${id}`).send({ status: 'APPROVATA' }).expect(400);
      expect(admin.updateEntry).not.toHaveBeenCalled();
      expect(admin.updateSkill).not.toHaveBeenCalled();
    });

    it('GET /api/admin/skills: active arriva come booleano', async () => {
      await http().get('/api/admin/skills?active=false&status=PROPOSTA').expect(200);
      expect(admin.listSkills).toHaveBeenCalledWith({ active: false, status: 'PROPOSTA' });
      await http().get('/api/admin/skills?status=BOH').expect(400);
    });

    it('proposte: elenco, contatore, approva con correzioni, rifiuta con motivo', async () => {
      proposals.countPending.mockResolvedValue({ count: 2 });
      await http().get('/api/admin/skills/proposals').expect(200);
      expect((await http().get('/api/admin/skills/proposals/count').expect(200)).body).toEqual({ count: 2 });

      await http().post(`/api/admin/skills/${id}/approve`).send({ name: 'Svelte' }).expect(200);
      expect(proposals.approve).toHaveBeenCalledWith(user.id, id, { name: 'Svelte' });

      await http().post(`/api/admin/skills/${id}/reject`).send({ reason: '  Doppione di Vue ' }).expect(200);
      expect(proposals.reject).toHaveBeenCalledWith(user.id, id, 'Doppione di Vue');

      await http().post(`/api/admin/skills/${id}/reject`).send({}).expect(200);
      expect(proposals.reject).toHaveBeenLastCalledWith(user.id, id, undefined);
    });
  });
});
