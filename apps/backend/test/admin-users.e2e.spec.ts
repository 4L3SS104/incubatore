import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountsService } from '../src/admin/accounts.service.js';
import { AuditLogQueryService } from '../src/admin/audit-log-query.service.js';
import { DomainsService } from '../src/admin/domains.service.js';
import {
  AdminAuditLogController,
  AdminDomainsController,
  AdminUsersController,
} from '../src/admin/management.controller.js';
import { AdminUsersService } from '../src/admin/users.service.js';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { setupApp } from '../src/setup.js';

/** Rotte di RF-03 con i service finti: percorsi, validazione dei DTO e permessi dichiarati. */
describe('API admin · utenti, domini e log (RF-03)', () => {
  let app: INestApplication;
  const admin = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'admin@itsincom.it', role: 'ADMIN' };
  const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
  const users = { list: vi.fn(), changeRole: vi.fn(), suspend: vi.fn(), reactivate: vi.fn() };
  const accounts = { create: vi.fn(), createPasswordLink: vi.fn(), remove: vi.fn() };
  const domains = { list: vi.fn(), create: vi.fn(), setActive: vi.fn() };
  const log = { list: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminUsersController, AdminDomainsController, AdminAuditLogController],
      providers: [
        { provide: AdminUsersService, useValue: users },
        { provide: AccountsService, useValue: accounts },
        { provide: DomainsService, useValue: domains },
        { provide: AuditLogQueryService, useValue: log },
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
    users.list.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20, activeAdmins: 1 });
    users.suspend.mockResolvedValue({ id });
    users.changeRole.mockResolvedValue({ id });
    domains.create.mockResolvedValue({ id });
    domains.setActive.mockResolvedValue({ id });
    log.list.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
  });

  const http = () => request(app.getHttpServer());

  it('tutti e tre i controller sono solo per ADMIN', () => {
    for (const c of [AdminUsersController, AdminDomainsController, AdminAuditLogController]) {
      expect(Reflect.getMetadata(ROLES_KEY, c)).toEqual(['ADMIN']);
    }
  });

  it('GET /admin/users converte pagina e filtri; valori non validi danno 400', async () => {
    await http().get('/api/admin/users?page=2&pageSize=50&role=DOCENTE&status=SOSPESO&q=giu').expect(200);
    expect(users.list).toHaveBeenCalledWith({ page: 2, pageSize: 50, role: 'DOCENTE', status: 'SOSPESO', q: 'giu' });
    await http().get('/api/admin/users?pageSize=500').expect(400);
    await http().get('/api/admin/users?role=CAPO').expect(400);
  });

  it('POST /admin/users: dati ripuliti; nome, email e ruolo obbligatori', async () => {
    const input = { firstName: ' Giulia ', lastName: 'Rossi', email: ' Giulia@Studenti.itsincom.it ', role: 'STUDENTE' };
    accounts.create.mockResolvedValue({ user: { id }, passwordLink: { url: 'x', expiresAt: 'y' } });
    await http().post('/api/admin/users').send(input).expect(201);
    expect(accounts.create).toHaveBeenCalledWith(admin.id, { firstName: 'Giulia', lastName: 'Rossi', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' });
    await http().post('/api/admin/users').send({ ...input, email: 'non-email' }).expect(400);
    await http().post('/api/admin/users').send({ ...input, role: undefined }).expect(400);
    await http().post('/api/admin/users').send({ ...input, password: 'Scelta123!' }).expect(400);
  });

  it('link password ed eliminazione: motivo obbligatorio solo per eliminare', async () => {
    accounts.createPasswordLink.mockResolvedValue({ url: 'x', expiresAt: 'y' });
    await http().post(`/api/admin/users/${id}/password-link`).expect(201);
    const res = await http().delete(`/api/admin/users/${id}`).send({ reason: ' ' }).expect(400);
    expect(res.body.message).toEqual(['REASON_REQUIRED']);
    await http().delete(`/api/admin/users/${id}`).send({ reason: 'Richiesta della persona' }).expect(204);
    expect(accounts.remove).toHaveBeenCalledWith(admin.id, id, 'Richiesta della persona');
  });

  it('PATCH role: ruolo obbligatorio e valido', async () => {
    await http().patch(`/api/admin/users/${id}/role`).send({ role: 'DOCENTE' }).expect(200);
    expect(users.changeRole).toHaveBeenCalledWith(admin.id, id, 'DOCENTE');
    const res = await http().patch(`/api/admin/users/${id}/role`).send({}).expect(400);
    expect(res.body.message).toContain('ROLE_REQUIRED');
  });

  it('sospensione: motivazione obbligatoria (spazi non valgono)', async () => {
    const res = await http().post(`/api/admin/users/${id}/suspend`).send({ reason: '   ' }).expect(400);
    expect(res.body.message).toEqual(['REASON_REQUIRED']);
    expect(users.suspend).not.toHaveBeenCalled();
    await http().post(`/api/admin/users/${id}/suspend`).send({ reason: ' Spam ' }).expect(200);
    expect(users.suspend).toHaveBeenCalledWith(admin.id, id, 'Spam');
  });

  it('domini: minuscolo e senza @; active booleano', async () => {
    await http().post('/api/admin/domains').send({ domain: ' @Nuovo.IT ' }).expect(201);
    expect(domains.create).toHaveBeenCalledWith(admin.id, 'nuovo.it');
    await http().patch(`/api/admin/domains/${id}`).send({ active: false }).expect(200);
    expect(domains.setActive).toHaveBeenCalledWith(admin.id, id, false);
    const res = await http().patch(`/api/admin/domains/${id}`).send({ active: 'no' }).expect(400);
    expect(res.body.message).toContain('ACTIVE_REQUIRED');
  });

  it('log: filtri validati', async () => {
    await http()
      .get(`/api/admin/audit-log?adminId=${admin.id}&action=ACCOUNT_SOSPESO&from=2026-12-01T00:00:00.000Z`)
      .expect(200);
    expect(log.list).toHaveBeenCalledWith({ adminId: admin.id, action: 'ACCOUNT_SOSPESO', from: '2026-12-01T00:00:00.000Z' });
    await http().get('/api/admin/audit-log?from=ieri').expect(400);
  });
});
