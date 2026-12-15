import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../src/auth/decorators/public.decorator.js';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { AdminModerationController, AdminReportsController, ReportsController } from '../src/reports/reports.controller.js';
import { ReportsAdminService } from '../src/reports/reports-admin.service.js';
import { ReportsService } from '../src/reports/reports.service.js';
import { setupApp } from '../src/setup.js';

/** Rotte di RF-16 con i service finti: validazione, motivi, ruoli dichiarati. */
describe('API segnalazioni e moderazione (RF-16)', () => {
  let app: INestApplication;
  const user = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'admin@itsincom.it', role: 'ADMIN' };
  const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
  const reports = { create: vi.fn() };
  const admin = { list: vi.fn(), detail: vi.fn(), archive: vi.fn(), hide: vi.fn(), suspendAuthor: vi.fn(), restore: vi.fn(), hideContent: vi.fn(), restoreContent: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ReportsController, AdminReportsController, AdminModerationController],
      providers: [
        { provide: ReportsService, useValue: reports },
        { provide: ReportsAdminService, useValue: admin },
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
    reports.create.mockResolvedValue({ id, status: 'APERTA' });
    admin.list.mockResolvedValue([]);
    admin.detail.mockResolvedValue({ targetType: 'PROGETTO' });
  });

  const http = () => request(app.getHttpServer());

  it('POST /reports: motivo dalla lista, dettagli ripuliti (201)', async () => {
    await http().post('/api/reports').send({ targetType: 'PROGETTO', targetId: id, reason: 'SPAM', details: '  Link sospetti  ' }).expect(201);
    expect(reports.create).toHaveBeenCalledWith(user, { targetType: 'PROGETTO', targetId: id, reason: 'SPAM', details: 'Link sospetti' });
  });

  it.each([
    [{ targetType: 'COMMENTO', targetId: id, reason: 'SPAM' }, 'tipo inesistente'],
    [{ targetType: 'PROGETTO', targetId: 'abc', reason: 'SPAM' }, 'id non UUID'],
    [{ targetType: 'PROGETTO', targetId: id, reason: 'NON_MI_PIACE' }, 'motivo fuori lista'],
    [{ targetType: 'PROGETTO', targetId: id }, 'motivo mancante'],
    [{ targetType: 'PROGETTO', targetId: id, reason: 'ALTRO', details: 'x'.repeat(501) }, 'dettagli oltre 500'],
  ])('POST /reports: 400 con %o (%s)', async (body, _why) => {
    await http().post('/api/reports').send(body).expect(400);
    expect(reports.create).not.toHaveBeenCalled();
  });

  it('POST /reports: solo Studenti e Docenti (l’admin gestisce, non segnala)', () => {
    expect(Reflect.getMetadata(ROLES_KEY, ReportsController.prototype.create)).toEqual(['STUDENTE', 'DOCENTE']);
  });

  it('GET /admin/reports: filtri per stato e tipo; valori sbagliati 400', async () => {
    await http().get('/api/admin/reports?status=ARCHIVIATA&targetType=PROVA').expect(200);
    expect(admin.list).toHaveBeenCalledWith({ status: 'ARCHIVIATA', targetType: 'PROVA' });
    await http().get('/api/admin/reports?status=FORSE').expect(400);
  });

  it('GET /admin/reports/:id: dettaglio', async () => {
    await http().get(`/api/admin/reports/${id}`).expect(200);
    expect(admin.detail).toHaveBeenCalledWith(id);
    await http().get('/api/admin/reports/abc').expect(400);
  });

  it('azioni: archivia con motivo facoltativo; nascondi, sospendi e ripristina con motivo obbligatorio (204)', async () => {
    await http().post(`/api/admin/reports/${id}/archive`).send({}).expect(204);
    expect(admin.archive).toHaveBeenCalledWith(user.id, id, undefined);
    await http().post(`/api/admin/reports/${id}/hide`).send({ reason: ' Offensivo ' }).expect(204);
    expect(admin.hide).toHaveBeenCalledWith(user.id, id, 'Offensivo');
    await http().post(`/api/admin/reports/${id}/suspend-author`).send({ reason: 'Spam ripetuto' }).expect(204);
    expect(admin.suspendAuthor).toHaveBeenCalledWith(user.id, id, 'Spam ripetuto');
    await http().post(`/api/admin/reports/${id}/restore`).send({ reason: 'Errore' }).expect(204);
    expect(admin.restore).toHaveBeenCalledWith(user.id, id, 'Errore');
  });

  it.each(['hide', 'suspend-author', 'restore'])('%s senza motivo: 400 REASON_REQUIRED', async (action) => {
    const res = await http().post(`/api/admin/reports/${id}/${action}`).send({ reason: '   ' });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.message)).toContain('REASON_REQUIRED');
  });

  it('moderazione diretta: nascondi e ripristina un contenuto senza segnalazione (204)', async () => {
    await http().post('/api/admin/moderation/hide').send({ targetType: 'PROVA', targetId: id, reason: ' Offensivo ' }).expect(204);
    expect(admin.hideContent).toHaveBeenCalledWith(user.id, 'PROVA', id, 'Offensivo');
    await http().post('/api/admin/moderation/restore').send({ targetType: 'PROFILO', targetId: id, reason: 'Errore' }).expect(204);
    expect(admin.restoreContent).toHaveBeenCalledWith(user.id, 'PROFILO', id, 'Errore');
  });

  it.each([
    [{ targetType: 'PROGETTO', targetId: id, reason: '  ' }, 'REASON_REQUIRED'],
    [{ targetType: 'PROGETTO', targetId: 'abc', reason: 'x' }, 'TARGET_INVALID'],
    // I messaggi della chat solo da una segnalazione: l'admin non legge le chat.
    [{ targetType: 'MESSAGGIO', targetId: id, reason: 'x' }, 'TARGET_INVALID'],
  ])('moderazione diretta: 400 con %o (%s)', async (body, code) => {
    for (const action of ['hide', 'restore']) {
      const res = await http().post(`/api/admin/moderation/${action}`).send(body);
      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body.message)).toContain(code);
    }
    expect(admin.hideContent).not.toHaveBeenCalled();
    expect(admin.restoreContent).not.toHaveBeenCalled();
  });

  it('le rotte admin sono solo per l’admin; nessuna rotta pubblica', () => {
    expect(Reflect.getMetadata(ROLES_KEY, AdminReportsController)).toEqual(['ADMIN']);
    expect(Reflect.getMetadata(ROLES_KEY, AdminModerationController)).toEqual(['ADMIN']);
    for (const handler of [ReportsController.prototype.create, AdminReportsController.prototype.list]) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
    }
  });
});
