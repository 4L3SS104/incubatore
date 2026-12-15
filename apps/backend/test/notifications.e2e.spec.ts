import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { NotificationsController } from '../src/notifications/notifications.controller.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { setupApp } from '../src/setup.js';

/** Rotte di RF-15 con il service finto: percorsi, validazione e che si passi sempre l'utente loggato. */
describe('API notifiche (RF-15)', () => {
  let app: INestApplication;
  const me = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
  const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
  const service = { list: vi.fn(), unreadCount: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [{ provide: NotificationsService, useValue: service }],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((req: Request & { user?: unknown }, _res: Response, next: NextFunction) => {
      req.user = me;
      next();
    });
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    vi.clearAllMocks();
    service.list.mockResolvedValue({ items: [], nextCursor: null, unreadCount: 0 });
    service.unreadCount.mockResolvedValue(3);
    service.markRead.mockResolvedValue({ id });
    service.markAllRead.mockResolvedValue({ updated: 3 });
  });

  const http = () => request(app.getHttpServer());

  it('per tutti gli utenti loggati, admin compreso (nessun @Roles)', () => {
    expect(Reflect.getMetadata(ROLES_KEY, NotificationsController)).toBeUndefined();
  });

  it('GET /me/notifications: limite e "solo non lette" convertiti; limite troppo alto 400', async () => {
    await http().get('/api/me/notifications?limit=5&unread=true').expect(200);
    expect(service.list).toHaveBeenCalledWith(me.id, { limit: 5, unread: true });
    await http().get('/api/me/notifications?limit=500').expect(400);
  });

  it('GET /me/notifications/unread-count', async () => {
    await http().get('/api/me/notifications/unread-count').expect(200, { unreadCount: 3 });
    expect(service.unreadCount).toHaveBeenCalledWith(me.id);
  });

  it('POST read e read-all', async () => {
    await http().post(`/api/me/notifications/${id}/read`).expect(200);
    expect(service.markRead).toHaveBeenCalledWith(me.id, id);
    await http().post('/api/me/notifications/read-all').expect(200, { updated: 3 });
    await http().post('/api/me/notifications/123/read').expect(400);
  });
});
