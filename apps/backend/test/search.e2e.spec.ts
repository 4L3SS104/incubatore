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

/** Rotta di RF-13 con il service finto: validazione della query string, chi può cercare. */
describe('API ricerca persone (RF-13)', () => {
  let app: INestApplication;
  const user = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
  const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
  const FIGMA = '4fa05b87-d162-4ecf-bb05-6d8c2b3e5f70';
  const search = { people: vi.fn() };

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
    search.people.mockReset();
    search.people.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
  });

  const http = () => request(app.getHttpServer());
  const queryOf = () => search.people.mock.calls[0][0];

  it('tutti i filtri: competenze ripetute o separate da virgola, numeri e booleani convertiti', async () => {
    await http()
      .get('/api/search/people')
      .query(`q=vue&skillIds=${VUE}&skillIds=${FIGMA}&minLevel=AVANZATO&availability=DISPONIBILE`)
      .query(`studyPathId=${VUE}&onlyTeachers=true&page=2&pageSize=10`)
      .expect(200);
    expect(queryOf()).toEqual({
      q: 'vue',
      skillIds: [VUE, FIGMA],
      minLevel: 'AVANZATO',
      availability: 'DISPONIBILE',
      studyPathId: VUE,
      onlyTeachers: true,
      page: 2,
      pageSize: 10,
    });
    expect(search.people.mock.calls[0][1]).toEqual(user);

    search.people.mockClear();
    await http().get(`/api/search/people?skillIds=${VUE},${FIGMA}&onlyTeachers=false`).expect(200);
    expect(queryOf()).toEqual({ skillIds: [VUE, FIGMA], onlyTeachers: false });
  });

  it('una sola competenza diventa comunque una lista; testo ripulito', async () => {
    await http().get(`/api/search/people?skillIds=${VUE}&q=%20%20giulia%20`).expect(200);
    expect(queryOf()).toEqual({ skillIds: [VUE], q: 'giulia' });
  });

  it.each([
    ['skillIds=abc', 'competenza non UUID'],
    ['minLevel=ESPERTO', 'livello inesistente'],
    ['availability=FORSE', 'disponibilità inesistente'],
    ['studyPathId=abc', 'percorso non UUID'],
    ['onlyTeachers=forse', 'booleano non valido'],
    ['page=0', 'pagina sotto 1'],
    ['pageSize=51', 'più di 50 per pagina'],
    [`q=${'x'.repeat(101)}`, 'testo oltre 100 caratteri'],
    ['email=a@b.it', 'parametro sconosciuto'],
  ])('400 con %s (%s)', async (qs) => {
    await http().get(`/api/search/people?${qs}`).expect(400);
    expect(search.people).not.toHaveBeenCalled();
  });

  it('400 con più di 10 competenze', async () => {
    const many = Array.from({ length: 11 }, () => `skillIds=${VUE}`).join('&');
    await http().get(`/api/search/people?${many}`).expect(400);
  });

  it('serve il login (non pubblica) e vale per tutti i ruoli, admin compreso', () => {
    const handler = SearchController.prototype.people;
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, SearchController)).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, SearchController)).toBeUndefined();
  });
});
