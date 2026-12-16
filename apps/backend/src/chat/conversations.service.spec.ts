import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { decodeCursor, encodeCursor } from '../projects/project-rules.js';
import type { ChatGateway } from './chat.gateway.js';
import { ConversationsService } from './conversations.service.js';

const ME = '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c';
const OTHER = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
const CONV = '2d8e3f65-bf4a-4cad-98e3-4b6a0f1c3d5e';

function user(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    firstName: id === ME ? 'Sara' : 'Luca',
    lastName: 'Neri',
    role: 'STUDENTE',
    status: 'ATTIVO',
    availability: 'DISPONIBILE',
    availableUntil: null,
    avatarPath: null,
    profileHiddenAt: null,
    ...overrides,
  };
}

function message(i: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `00000000-0000-4000-8000-00000000000${i}`,
    conversationId: CONV,
    senderId: OTHER,
    body: `messaggio ${i}`,
    deletedAt: null,
    hiddenAt: null,
    createdAt: new Date(`2026-12-16T10:0${i}:00Z`),
    ...overrides,
  };
}

function conversation(overrides: Record<string, unknown> = {}) {
  return {
    id: CONV,
    lastMessageAt: new Date('2026-12-16T10:03:00Z'),
    participants: [
      { userId: ME, lastReadAt: new Date('2026-12-16T10:01:00Z'), user: user(ME) },
      { userId: OTHER, lastReadAt: null, user: user(OTHER) },
    ],
    messages: [message(3)],
    ...overrides,
  };
}

function makePrisma() {
  const prisma = {
    user: { findUnique: vi.fn() },
    conversation: { upsert: vi.fn(), findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn(), update: vi.fn() },
    conversationParticipant: { findUnique: vi.fn(), findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn() },
    message: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn(), count: vi.fn().mockResolvedValue(0), create: vi.fn() },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  return prisma;
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  return ((err as HttpException).getResponse() as { code: string }).code;
}

describe('ConversationsService (chat base: solo testo, tra due persone)', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let gateway: { emitToUsers: ReturnType<typeof vi.fn> };
  let service: ConversationsService;

  beforeEach(() => {
    prisma = makePrisma();
    gateway = { emitToUsers: vi.fn() };
    service = new ConversationsService(prisma as unknown as PrismaService, gateway as unknown as ChatGateway);
  });

  describe('apri una chat con una persona', () => {
    it('non con sé stessi', async () => {
      expect(await errorCode(service.open(ME, ME))).toBe('CHAT_SELF');
    });

    it.each([
      ['non esiste', null],
      ['è un admin', user(OTHER, { role: 'ADMIN' })],
      ['è sospesa', user(OTHER, { status: 'SOSPESO' })],
      ['non è ancora approvata', user(OTHER, { status: 'IN_ATTESA_APPROVAZIONE' })],
    ])('non con una persona che %s', async (_label, found) => {
      prisma.user.findUnique.mockResolvedValue(found);
      expect(await errorCode(service.open(ME, OTHER))).toBe('CHAT_USER_NOT_FOUND');
    });

    it('una sola chat per coppia: stessa chiave in qualsiasi ordine, con i due partecipanti', async () => {
      prisma.user.findUnique.mockResolvedValue(user(OTHER));
      prisma.conversation.upsert.mockResolvedValue({ id: CONV });
      prisma.conversation.findFirst.mockResolvedValue(conversation());
      const c = await service.open(ME, OTHER);
      const key = [ME, OTHER].sort().join('_');
      expect(prisma.conversation.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { directKey: key },
          update: {},
          create: { directKey: key, participants: { create: [{ userId: ME }, { userId: OTHER }] } },
        }),
      );
      expect(c.id).toBe(CONV);
      expect(c.other.id).toBe(OTHER);
    });
  });

  describe('lista e dettaglio', () => {
    it('lista: solo le mie chat con almeno un messaggio, dalla più recente, con l’altra persona e i non letti', async () => {
      prisma.conversation.findMany.mockResolvedValue([conversation()]);
      prisma.message.count.mockResolvedValue(2);
      const list = await service.list(ME);
      expect(prisma.conversation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { participants: { some: { userId: ME } }, lastMessageAt: { not: null } },
          orderBy: { lastMessageAt: 'desc' },
        }),
      );
      expect(prisma.message.count).toHaveBeenCalledWith({
        where: { conversationId: CONV, senderId: { not: ME }, createdAt: { gt: new Date('2026-12-16T10:01:00Z') } },
      });
      expect(list).toEqual([
        {
          id: CONV,
          other: expect.objectContaining({ id: OTHER, firstName: 'Luca', role: 'STUDENTE' }),
          canWrite: true,
          unreadCount: 2,
          lastMessage: {
            id: message(3).id,
            conversationId: CONV,
            senderId: OTHER,
            body: 'messaggio 3',
            status: 'VISIBILE',
            createdAt: '2026-12-16T10:03:00.000Z',
          },
          lastMessageAt: '2026-12-16T10:03:00.000Z',
        },
      ]);
    });

    it('messaggio eliminato o nascosto dalla moderazione: niente testo', async () => {
      prisma.conversation.findMany.mockResolvedValue([
        conversation({ messages: [message(3, { hiddenAt: new Date() })] }),
        conversation({ id: 'c2', messages: [message(2, { deletedAt: new Date() })] }),
      ]);
      const [hidden, deleted] = await service.list(ME);
      expect(hidden.lastMessage).toMatchObject({ body: null, status: 'NASCOSTO' });
      expect(deleted.lastMessage).toMatchObject({ body: null, status: 'ELIMINATO' });
    });

    it('con una persona sospesa non si può più scrivere', async () => {
      prisma.conversation.findFirst.mockResolvedValue(
        conversation({ participants: [conversation().participants[0], { userId: OTHER, lastReadAt: null, user: user(OTHER, { status: 'SOSPESO' }) }] }),
      );
      expect((await service.get(ME, CONV)).canWrite).toBe(false);
    });

    it('chat di altri: 404', async () => {
      prisma.conversation.findFirst.mockResolvedValue(null);
      expect(await errorCode(service.get(ME, CONV))).toBe('CONVERSATION_NOT_FOUND');
      expect(prisma.conversation.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: CONV, participants: { some: { userId: ME } } } }),
      );
    });

    it('contatore: quante chat hanno messaggi non letti', async () => {
      prisma.conversationParticipant.findMany.mockResolvedValue([
        { conversationId: 'c1', lastReadAt: null },
        { conversationId: 'c2', lastReadAt: new Date('2026-12-16T10:00:00Z') },
        { conversationId: 'c3', lastReadAt: new Date('2026-12-16T11:00:00Z') },
      ]);
      prisma.message.findFirst.mockResolvedValueOnce({ id: 'm' }).mockResolvedValueOnce({ id: 'm' }).mockResolvedValueOnce(null);
      expect(await service.unreadCount(ME)).toBe(2);
      expect(prisma.message.findFirst).toHaveBeenCalledWith({
        where: { conversationId: 'c2', senderId: { not: ME }, createdAt: { gt: new Date('2026-12-16T10:00:00Z') } },
        select: { id: true },
      });
    });
  });

  describe('messaggi', () => {
    it('ultimi 30, dal più vecchio al più nuovo, con il cursore per caricare i precedenti', async () => {
      prisma.conversationParticipant.findUnique.mockResolvedValue({ userId: ME });
      prisma.message.findMany.mockResolvedValue([message(3), message(2), message(1)]);
      const page = await service.messages(ME, CONV, { limit: 2 });
      expect(prisma.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { conversationId: CONV }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 3 }),
      );
      expect(page.items.map((m) => m.body)).toEqual(['messaggio 2', 'messaggio 3']);
      expect(decodeCursor(page.nextCursor!)).toEqual({ createdAt: message(2).createdAt, id: message(2).id });
    });

    it('con il cursore prende solo i messaggi più vecchi; senza altri messaggi niente cursore', async () => {
      prisma.conversationParticipant.findUnique.mockResolvedValue({ userId: ME });
      prisma.message.findMany.mockResolvedValue([message(1)]);
      const cursor = encodeCursor(message(2).createdAt, message(2).id);
      const page = await service.messages(ME, CONV, { cursor });
      expect(prisma.message.findMany.mock.calls[0][0].where).toEqual({
        conversationId: CONV,
        OR: [{ createdAt: { lt: message(2).createdAt } }, { createdAt: message(2).createdAt, id: { lt: message(2).id } }],
      });
      expect(page.nextCursor).toBeNull();
    });

    it('messaggi di una chat di altri: 404', async () => {
      prisma.conversationParticipant.findUnique.mockResolvedValue(null);
      expect(await errorCode(service.messages(ME, CONV, {}))).toBe('CONVERSATION_NOT_FOUND');
    });

    it('invio: salva il messaggio, aggiorna la chat, per me è già letto e arriva in tempo reale a tutti e due', async () => {
      prisma.conversationParticipant.findUnique.mockResolvedValue({ userId: ME });
      prisma.conversationParticipant.findMany.mockResolvedValue([{ userId: OTHER, user: { status: 'ATTIVO' } }]);
      prisma.message.create.mockResolvedValue(message(4, { senderId: ME, body: 'ciao' }));
      const sent = await service.send(ME, CONV, 'ciao');

      expect(prisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: { conversationId: CONV, senderId: ME, body: 'ciao' } }),
      );
      const at = message(4).createdAt;
      expect(prisma.conversation.update).toHaveBeenCalledWith({ where: { id: CONV }, data: { lastMessageAt: at } });
      expect(prisma.conversationParticipant.updateMany).toHaveBeenCalledWith({
        where: { conversationId: CONV, userId: ME },
        data: { lastReadAt: at },
      });
      expect(sent).toMatchObject({ senderId: ME, body: 'ciao', status: 'VISIBILE' });
      expect(gateway.emitToUsers).toHaveBeenCalledWith([ME, OTHER], 'message:new', sent);
    });

    it('invio a una persona sospesa: 409 e niente messaggio', async () => {
      prisma.conversationParticipant.findUnique.mockResolvedValue({ userId: ME });
      prisma.conversationParticipant.findMany.mockResolvedValue([{ userId: OTHER, user: { status: 'SOSPESO' } }]);
      expect(await errorCode(service.send(ME, CONV, 'ciao'))).toBe('CHAT_USER_NOT_ACTIVE');
      expect(prisma.message.create).not.toHaveBeenCalled();
      expect(gateway.emitToUsers).not.toHaveBeenCalled();
    });

    it('invio in una chat di altri: 404', async () => {
      prisma.conversationParticipant.findUnique.mockResolvedValue(null);
      expect(await errorCode(service.send(ME, CONV, 'ciao'))).toBe('CONVERSATION_NOT_FOUND');
    });

    it('segna come letta fino a ora; chat di altri: 404', async () => {
      prisma.conversationParticipant.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
      await service.markRead(ME, CONV);
      expect(prisma.conversationParticipant.updateMany).toHaveBeenCalledWith({
        where: { conversationId: CONV, userId: ME },
        data: { lastReadAt: expect.any(Date) },
      });
      expect(await errorCode(service.markRead(ME, CONV))).toBe('CONVERSATION_NOT_FOUND');
    });
  });
});
