import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminController } from '../src/admin/admin.controller.js';
import { ApprovalsService } from '../src/admin/approvals.service.js';
import { DashboardService } from '../src/admin/dashboard.service.js';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { setupApp } from '../src/setup.js';

/** Rotte di RF-02 con i service finti: percorsi, validazione dei DTO e permessi dichiarati. */
describe('API admin · approvazioni e dashboard (RF-02)', () => {
  let app: INestApplication;
  const admin = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'admin@itsincom.it', role: 'ADMIN' };
  const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
  const approvals = { listPending: vi.fn(), approve: vi.fn(), bulkApprove: vi.fn(), reject: vi.fn() };
  const dashboard = { dashboard: vi.fn(), counts: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        { provide: ApprovalsService, useValue: approvals },
        { provide: DashboardService, useValue: dashboard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((req: Request & { user?: unknown }, _res: Response, next: NextFunction) => {
      req.user = admin;
      next();
    });
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    vi.clearAllMocks();
    approvals.approve.mockResolvedValue({ id, status: 'ATTIVO' });
    approvals.reject.mockResolvedValue({ id, status: 'RIFIUTATO' });
    approvals.bulkApprove.mockResolvedValue({ approved: [id], skipped: [] });
  });

  const http = () => request(app.getHttpServer());

  it('tutto il controller è solo per ADMIN', () => {
    expect(Reflect.getMetadata(ROLES_KEY, AdminController)).toEqual(['ADMIN']);
  });

  it('POST /admin/users/:id/approve passa id e admin al service', async () => {
    await http().post(`/api/admin/users/${id}/approve`).expect(200, { id, status: 'ATTIVO' });
    expect(approvals.approve).toHaveBeenCalledWith(admin.id, id);
  });

  it('id non UUID: 400', async () => {
    await http().post('/api/admin/users/123/approve').expect(400);
    expect(approvals.approve).not.toHaveBeenCalled();
  });

  it('rifiuto con motivo (ripulito dagli spazi) e senza motivo', async () => {
    await http().post(`/api/admin/users/${id}/reject`).send({ reason: '  Non iscritto  ' }).expect(200);
    expect(approvals.reject).toHaveBeenLastCalledWith(admin.id, id, 'Non iscritto');
    await http().post(`/api/admin/users/${id}/reject`).send({}).expect(200);
    expect(approvals.reject).toHaveBeenLastCalledWith(admin.id, id, undefined);
  });

  it('motivo troppo lungo: 400', async () => {
    await http().post(`/api/admin/users/${id}/reject`).send({ reason: 'x'.repeat(501) }).expect(400);
  });

  it('approvazione multipla: serve almeno un UUID valido', async () => {
    await http().post('/api/admin/users/bulk-approve').send({ ids: [id] }).expect(200);
    expect(approvals.bulkApprove).toHaveBeenCalledWith(admin.id, [id]);
    await http().post('/api/admin/users/bulk-approve').send({ ids: [] }).expect(400);
    await http().post('/api/admin/users/bulk-approve').send({ ids: ['non-uuid'] }).expect(400);
  });

  it('dashboard, contatori e lista in attesa', async () => {
    dashboard.dashboard.mockResolvedValue({ counts: { pendingUsers: 1, openReports: 0, pendingSkills: 2 }, recentLog: [] });
    dashboard.counts.mockResolvedValue({ pendingUsers: 1, openReports: 0, pendingSkills: 2 });
    approvals.listPending.mockResolvedValue({ verified: [], unverified: [] });

    const res = await http().get('/api/admin/dashboard').expect(200);
    expect(res.body.counts.pendingSkills).toBe(2);
    await http().get('/api/admin/counts').expect(200);
    await http().get('/api/admin/pending-users').expect(200, { verified: [], unverified: [] });
  });
});
