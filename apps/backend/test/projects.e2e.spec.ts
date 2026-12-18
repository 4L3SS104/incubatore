import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../src/auth/decorators/public.decorator.js';
import { ProjectRolesController } from '../src/projects/project-roles.controller.js';
import { ProjectRolesService } from '../src/projects/project-roles.service.js';
import { ProjectViewService } from '../src/projects/project-view.service.js';
import { ProjectsController } from '../src/projects/projects.controller.js';
import { ProjectsService } from '../src/projects/projects.service.js';
import { setupApp } from '../src/setup.js';
import { signedImageUrl } from '../src/storage/signed-url.js';

/** Rotte di RF-08/09 con i service finti: percorsi, validazione dei DTO, rotte pubbliche. */
describe('API progetti e ruoli (RF-08, RF-09)', () => {
  let app: INestApplication;
  const user = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
  const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
  const roleId = '2d8e3f65-bf4a-4cad-98e3-4b6a0f1c3d5e';
  const skillId = '3e9f4a76-c05b-4dbe-a9f4-5c7b1a2d4e6f';
  const projects = {
    create: vi.fn(),
    update: vi.fn(),
    setImage: vi.fn(),
    removeImage: vi.fn(),
    image: vi.fn(),
    changeStatus: vi.fn(),
    remove: vi.fn(),
  };
  const view = { feed: vi.fn(), detail: vi.fn(), log: vi.fn() };
  const roles = { add: vi.fn(), update: vi.fn(), close: vi.fn(), reopen: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProjectsController, ProjectRolesController],
      providers: [
        { provide: ProjectsService, useValue: projects },
        { provide: ProjectViewService, useValue: view },
        { provide: ProjectRolesService, useValue: roles },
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
    for (const fn of [...Object.values(projects), ...Object.values(view), ...Object.values(roles)]) {
      fn.mockResolvedValue({ id });
    }
  });

  const http = () => request(app.getHttpServer());
  const validProject = {
    title: '  App aule studio  ',
    description: 'Prenotare le aule studio',
    roles: [{ title: 'Backend', seats: 2, skills: [{ skillId, minLevel: 'BASE' }] }],
  };

  it('POST /projects: passa utente e corpo ripulito al service', async () => {
    await http().post('/api/projects').send(validProject).expect(201);
    expect(projects.create.mock.calls[0][0]).toEqual(user);
    expect(projects.create.mock.calls[0][1].title).toBe('App aule studio');
  });

  it('POST /projects senza ruoli: 400 ROLES_REQUIRED', async () => {
    const res = await http()
      .post('/api/projects')
      .send({ ...validProject, roles: [] })
      .expect(400);
    expect(res.body.message).toContain('ROLES_REQUIRED');
    expect(projects.create).not.toHaveBeenCalled();
  });

  it('POST /projects con posti a 0 o competenza doppia: 400', async () => {
    const zero = { ...validProject, roles: [{ title: 'Backend', seats: 0, skills: [] }] };
    await http().post('/api/projects').send(zero).expect(400);
    const dup = {
      ...validProject,
      roles: [{ title: 'Backend', seats: 1, skills: [{ skillId }, { skillId, minLevel: 'AVANZATO' }] }],
    };
    const res = await http().post('/api/projects').send(dup).expect(400);
    expect(JSON.stringify(res.body.message)).toContain('DUPLICATE_SKILL');
  });

  it('GET /projects/feed con cursore e limite', async () => {
    await http().get('/api/projects/feed?cursor=abc&limit=5').expect(200);
    expect(view.feed).toHaveBeenCalledWith(user, 'abc', 5);
  });

  it('GET /projects/feed: limite oltre 30 → 400', async () => {
    await http().get('/api/projects/feed?limit=500').expect(400);
  });

  it('GET /projects/:id non UUID: 400', async () => {
    await http().get('/api/projects/123').expect(400);
    expect(view.detail).not.toHaveBeenCalled();
  });

  it('DELETE /projects/:id senza motivazione (o solo spazi): 400 REASON_REQUIRED', async () => {
    for (const body of [{}, { reason: '   ' }]) {
      const res = await http().delete(`/api/projects/${id}`).send(body).expect(400);
      expect(res.body.message).toEqual(['REASON_REQUIRED']);
    }
    expect(projects.remove).not.toHaveBeenCalled();
  });

  it('DELETE /projects/:id con motivazione: 204', async () => {
    projects.remove.mockResolvedValue(undefined);
    await http().delete(`/api/projects/${id}`).send({ reason: ' Non va più avanti ' }).expect(204);
    expect(projects.remove).toHaveBeenCalledWith(user, id, 'Non va più avanti');
  });

  it('POST /projects/:id/status con stato inventato: 400', async () => {
    await http().post(`/api/projects/${id}/status`).send({ status: 'ELIMINATO' }).expect(400);
    await http().post(`/api/projects/${id}/status`).send({ status: 'CONCLUSO' }).expect(200);
    expect(projects.changeStatus).toHaveBeenCalledWith(user, id, 'CONCLUSO');
  });

  it('POST /projects/:id/image: il file arriva al service', async () => {
    await http()
      .post(`/api/projects/${id}/image`)
      .attach('image', Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'cover.png')
      .expect(200);
    const file = projects.setImage.mock.calls[0][2];
    expect(file.originalname).toBe('cover.png');
    expect(file.buffer).toBeInstanceOf(Buffer);
  });

  it('GET /projects/:id/image è pubblica e risponde con il tipo giusto', async () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, ProjectsController.prototype.image)).toBe(true);
    projects.image.mockResolvedValue({ data: Buffer.from('img'), mime: 'image/webp' });
    await http().get(`/api/projects/${id}/image?v=1`).expect(403); // senza firma
    const res = await http().get(signedImageUrl(`/api/projects/${id}/image`, 'x/1.png')).expect(200);
    expect(res.headers['content-type']).toBe('image/webp');
  });

  it('PATCH /projects/:id/roles/:roleId passa i posti al service', async () => {
    await http().patch(`/api/projects/${id}/roles/${roleId}`).send({ seats: 3 }).expect(200);
    expect(roles.update).toHaveBeenCalledWith(user, id, roleId, { seats: 3 });
  });

  it('POST /projects/:id/roles/:roleId/close e /reopen', async () => {
    await http().post(`/api/projects/${id}/roles/${roleId}/close`).expect(200);
    await http().post(`/api/projects/${id}/roles/${roleId}/reopen`).expect(200);
    expect(roles.close).toHaveBeenCalledWith(user, id, roleId);
    expect(roles.reopen).toHaveBeenCalledWith(user, id, roleId);
  });
});
