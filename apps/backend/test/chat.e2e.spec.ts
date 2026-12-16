import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { ConversationsController } from '../src/chat/conversations.controller.js';
import { ConversationsService } from '../src/chat/conversations.service.js';
import { setupApp } from '../src/setup.js';

/** Rotte della chat base con il service finto: percorsi, validazione del testo e che si passi sempre l'utente loggato. */
describe('API chat (solo testo)', () => {
  let app: INestApplication;
  const me = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
  const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
  const service = {
    list: vi.fn(),
    unreadCount: vi.fn(),
    open: vi.fn(),
    get: vi.fn(),
    messages: vi.fn(),
    send: vi.fn(),
    markRead: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ConversationsController],
      providers: [{ provide: ConversationsService, useValue: service }],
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
    service.list.mockResolvedValue([]);
    service.unreadCount.mockResolvedValue(1);
    service.open.mockResolvedValue({ id });
    service.get.mockResolvedValue({ id });
    service.messages.mockResolvedValue({ items: [], nextCursor: null });
    service.send.mockResolvedValue({ id: 'm1' });
    service.markRead.mockResolvedValue(undefined);
  });

  const http = () => request(app.getHttpServer());

  it("solo Studente e Docente: l'admin non chatta", () => {
    expect(Reflect.getMetadata(ROLES_KEY, ConversationsController)).toEqual(['STUDENTE', 'DOCENTE']);
  });

  it('GET /conversations e il contatore dei non letti', async () => {
    await http().get('/api/conversations').expect(200, []);
    expect(service.list).toHaveBeenCalledWith(me.id);
    await http().get('/api/conversations/unread-count').expect(200, { unreadCount: 1 });
  });

  it('POST /conversations: serve un id valido', async () => {
    await http().post('/api/conversations').send({ userId: id }).expect(200);
    expect(service.open).toHaveBeenCalledWith(me.id, id);
    await http().post('/api/conversations').send({ userId: 'abc' }).expect(400);
  });

  it('GET messaggi: limite convertito; limite troppo alto o id non valido 400', async () => {
    await http().get(`/api/conversations/${id}/messages?limit=10`).expect(200);
    expect(service.messages).toHaveBeenCalledWith(me.id, id, { limit: 10 });
    await http().get(`/api/conversations/${id}/messages?limit=500`).expect(400);
    await http().get('/api/conversations/123/messages').expect(400);
  });

  it('POST messaggio: testo senza spazi ai lati; vuoto o oltre 2000 caratteri 400', async () => {
    await http().post(`/api/conversations/${id}/messages`).send({ body: '  ciao  ' }).expect(201);
    expect(service.send).toHaveBeenCalledWith(me.id, id, 'ciao');
    await http().post(`/api/conversations/${id}/messages`).send({ body: '   ' }).expect(400);
    await http().post(`/api/conversations/${id}/messages`).send({ body: 'x'.repeat(2001) }).expect(400);
    expect(service.send).toHaveBeenCalledTimes(1);
  });

  it('POST read: 204', async () => {
    await http().post(`/api/conversations/${id}/read`).expect(204);
    expect(service.markRead).toHaveBeenCalledWith(me.id, id);
  });
});
