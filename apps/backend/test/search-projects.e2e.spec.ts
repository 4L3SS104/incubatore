import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../src/auth/decorators/public.decorator.js';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { SearchController } from '../src/search/search.controller.js';
import { SearchService } from '../src/search/search.service.js';
import { setupApp } from '../src/setup.js';

/** Rotte di RF-14 con il service finto: validazione della query string, chi può cercare. */
describe('API ricerca progetti e ruoli (RF-14)', () => {
  let app: INestApplication;
  const user = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
  const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
  const AREA = '5ab16c98-e273-4fd0-8c16-7e9d3c4f6081';
  const search = { people: vi.fn(), projects: vi.fn(), roles: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SearchController],
      providers: [{ provide: SearchService, useValue: search }],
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
    for (const fn of Object.values(search)) {
      fn.mockReset();
      fn.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    }
  });

  const http = () => request(app.getHttpServer());

  it('GET /search/projects: tutti i filtri convertiti', async () => {
    await http()
      .get(`/api/search/projects?q=%20aule%20&skillIds=${VUE}&areaId=${AREA}&status=IN_LAVORAZIONE&onlyOpenRoles=true&page=2&pageSize=12`)
      .expect(200);
    expect(search.projects.mock.calls[0][0]).toEqual({
      q: 'aule',
      skillIds: [VUE],
      areaId: AREA,
      status: 'IN_LAVORAZIONE',
      onlyOpenRoles: true,
      page: 2,
      pageSize: 12,
    });
    expect(search.projects.mock.calls[0][1]).toEqual(user);
  });

  it('GET /search/roles: tutti i filtri convertiti', async () => {
    await http().get(`/api/search/roles?q=vue&skillIds=${VUE},${VUE.replace('3e', '4e')}&areaId=${AREA}&myLevel=BASE&fitsMe=true`).expect(200);
    expect(search.roles.mock.calls[0][0]).toEqual({
      q: 'vue',
      skillIds: [VUE, VUE.replace('3e', '4e')],
      areaId: AREA,
      myLevel: 'BASE',
      fitsMe: true,
    });
    expect(search.roles.mock.calls[0][1]).toEqual(user);
  });

  it.each([
    ['projects', 'status=CHIUSO'],
    ['projects', 'areaId=abc'],
    ['projects', 'onlyOpenRoles=forse'],
    ['projects', 'myLevel=BASE'],
    ['projects', 'pageSize=51'],
    ['roles', 'myLevel=ESPERTO'],
    ['roles', 'fitsMe=1'],
    ['roles', 'status=APERTO'],
    ['roles', 'skillIds=abc'],
    ['roles', 'page=0'],
  ])('400 su /search/%s con %s', async (route, qs) => {
    await http().get(`/api/search/${route}?${qs}`).expect(400);
    expect(search.projects).not.toHaveBeenCalled();
    expect(search.roles).not.toHaveBeenCalled();
  });

  it('servono il login (non pubbliche) e valgono per tutti i ruoli', () => {
    for (const handler of [SearchController.prototype.projects, SearchController.prototype.roles]) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, handler)).toBeUndefined();
    }
  });
});
