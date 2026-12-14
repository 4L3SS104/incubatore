import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ApplicationsService } from '../src/requests/applications.service.js';
import { InvitationsService } from '../src/requests/invitations.service.js';
import {
  ApplicationsController,
  InvitationsController,
  RequestSummaryController,
} from '../src/requests/requests.controller.js';
import { setupApp } from '../src/setup.js';

/** Rotte di RF-10/11 con i service finti: percorsi, validazione, ruoli. */
describe('API candidature e inviti (RF-10, RF-11)', () => {
  let app: INestApplication;
  const user = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
  const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
  const applications = {
    apply: vi.fn(),
    withdraw: vi.fn(),
    accept: vi.fn(),
    reject: vi.fn(),
    mine: vi.fn(),
    received: vi.fn(),
    forProject: vi.fn(),
  };
  const invitations = {
    invite: vi.fn(),
    withdraw: vi.fn(),
    accept: vi.fn(),
    reject: vi.fn(),
    received: vi.fn(),
    sent: vi.fn(),
    invitable: vi.fn(),
  };
  const prisma = { application: { count: vi.fn().mockResolvedValue(2) }, invitation: { count: vi.fn().mockResolvedValue(1) } };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ApplicationsController, InvitationsController, RequestSummaryController],
      providers: [
        { provide: ApplicationsService, useValue: applications },
        { provide: InvitationsService, useValue: invitations },
        { provide: PrismaService, useValue: prisma },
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
    for (const fn of [...Object.values(applications), ...Object.values(invitations)]) fn.mockResolvedValue({ id });
  });

  const http = () => request(app.getHttpServer());

  it('candidatura: messaggio obbligatorio, ripulito dagli spazi', async () => {
    const empty = await http().post(`/api/roles/${id}/applications`).send({ message: '   ' }).expect(400);
    expect(empty.body.message).toEqual(['MESSAGE_REQUIRED']);
    const missing = await http().post(`/api/roles/${id}/applications`).send({}).expect(400);
    expect(missing.body.message).toEqual(['MESSAGE_REQUIRED']);
    await http().post(`/api/roles/${id}/applications`).send({ message: '  Ciao  ' }).expect(201);
    expect(applications.apply).toHaveBeenCalledWith(user, id, 'Ciao');
  });

  it('risposte con messaggio facoltativo (vuoto = null)', async () => {
    await http().post(`/api/applications/${id}/accept`).send({}).expect(200);
    expect(applications.accept).toHaveBeenCalledWith(user, id, null);
    await http().post(`/api/applications/${id}/reject`).send({ message: '  ' }).expect(200);
    expect(applications.reject).toHaveBeenCalledWith(user, id, null);
    await http().post(`/api/invitations/${id}/accept`).send({ message: 'Ci sono!' }).expect(200);
    expect(invitations.accept).toHaveBeenCalledWith(user, id, 'Ci sono!');
  });

  it('invito: userId obbligatorio', async () => {
    const res = await http().post(`/api/roles/${id}/invitations`).send({}).expect(400);
    expect(res.body.message).toContain('USER_REQUIRED');
    await http().post(`/api/roles/${id}/invitations`).send({ userId: id }).expect(201);
    expect(invitations.invite).toHaveBeenCalledWith(user, id, id, null);
  });

  it('liste con filtro di stato valido', async () => {
    await http().get('/api/me/applications?status=IN_ATTESA').expect(200);
    expect(applications.mine).toHaveBeenCalledWith(user, 'IN_ATTESA');
    await http().get('/api/me/invitations/sent?status=BOH').expect(400);
    await http().get(`/api/me/projects/invitable?userId=${id}`).expect(200);
    expect(invitations.invitable).toHaveBeenCalledWith(user, id);
    const summary = await http().get('/api/me/requests/summary').expect(200);
    expect(summary.body).toEqual({ applicationsSent: 2, invitationsSent: 1, invitationsReceived: 1, applicationsReceived: 2 });
  });

  it('solo Studente e Docente: l’admin non partecipa ai progetti', () => {
    for (const ctrl of [ApplicationsController, InvitationsController, RequestSummaryController]) {
      expect(Reflect.getMetadata(ROLES_KEY, ctrl)).toEqual(['STUDENTE', 'DOCENTE']);
    }
  });
});
