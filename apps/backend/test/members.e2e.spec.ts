import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../src/auth/decorators/public.decorator.js';
import { MembersController } from '../src/projects/members.controller.js';
import { MembersService } from '../src/projects/members.service.js';
import { setupApp } from '../src/setup.js';

/** Rotte di RF-12 con il service finto: percorsi, motivazione obbligatoria, UUID, rotte non pubbliche. */
describe('API gestione membri (RF-12)', () => {
  let app: INestApplication;
  const user = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
  const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
  const memberId = '2d8e3f65-bf4a-4cad-98e3-4b6a0f1c3d5e';
  const members = { list: vi.fn(), remove: vi.fn(), leave: vi.fn(), transferOwnership: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MembersController],
      providers: [{ provide: MembersService, useValue: members }],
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
    members.list.mockResolvedValue({ active: [], past: [] });
  });

  const http = () => request(app.getHttpServer());

  it('GET /projects/:id/members: attivi ed ex membri', async () => {
    const res = await http().get(`/api/projects/${id}/members`).expect(200);
    expect(res.body).toEqual({ active: [], past: [] });
    expect(members.list).toHaveBeenCalledWith(user, id);
  });

  it('DELETE /projects/:id/members/:userId: rimuove con il motivo ripulito (204)', async () => {
    await http().delete(`/api/projects/${id}/members/${memberId}`).send({ reason: '  Non partecipa più  ' }).expect(204);
    expect(members.remove).toHaveBeenCalledWith(user, id, memberId, 'Non partecipa più');
  });

  it('POST /projects/:id/leave: esce con il motivo (204)', async () => {
    await http().post(`/api/projects/${id}/leave`).send({ reason: 'Troppi esami' }).expect(204);
    expect(members.leave).toHaveBeenCalledWith(user, id, 'Troppi esami');
  });

  it('POST /projects/:id/transfer-ownership: a chi e perché (204)', async () => {
    await http().post(`/api/projects/${id}/transfer-ownership`).send({ userId: memberId, reason: 'Cambio progetto' }).expect(204);
    expect(members.transferOwnership).toHaveBeenCalledWith(user, id, memberId, 'Cambio progetto');
  });

  it.each([
    ['delete', `/api/projects/${id}/members/${memberId}`],
    ['post', `/api/projects/${id}/leave`],
    ['post', `/api/projects/${id}/transfer-ownership`],
  ] as const)('motivo mancante o di soli spazi: 400 REASON_REQUIRED (%s %s)', async (method, url) => {
    for (const body of [{}, { reason: '   ' }]) {
      const res = await http()[method](url).send({ userId: memberId, ...body });
      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body.message)).toContain('REASON_REQUIRED');
    }
    expect(members.remove).not.toHaveBeenCalled();
    expect(members.leave).not.toHaveBeenCalled();
    expect(members.transferOwnership).not.toHaveBeenCalled();
  });

  it('UUID sbagliati o nuovo proprietario mancante: 400', async () => {
    await http().get('/api/projects/abc/members').expect(400);
    await http().delete(`/api/projects/${id}/members/abc`).send({ reason: 'x' }).expect(400);
    await http().post(`/api/projects/${id}/transfer-ownership`).send({ reason: 'x' }).expect(400);
    await http().post(`/api/projects/${id}/transfer-ownership`).send({ userId: 'abc', reason: 'x' }).expect(400);
    expect(members.transferOwnership).not.toHaveBeenCalled();
  });

  it('nessuna rotta pubblica: serve il login', () => {
    const proto = MembersController.prototype;
    for (const handler of [proto.list, proto.remove, proto.leave, proto.transferOwnership]) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
    }
  });
});
