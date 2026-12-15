import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { decodeCursor, encodeCursor } from '../projects/project-rules.js';
import { NotificationsService } from './notifications.service.js';

const ME = '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c';
const N1 = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';

function row(i: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `00000000-0000-4000-8000-00000000000${i}`,
    type: 'CANDIDATURA_RICEVUTA',
    payload: { projectTitle: 'Nido' },
    readAt: null,
    createdAt: new Date(`2026-12-14T10:0${i}:00Z`),
    ...overrides,
  };
}

function makePrisma() {
  return {
    notification: {
      create: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn(),
      count: vi.fn().mockResolvedValue(4),
      updateMany: vi.fn().mockResolvedValue({ count: 4 }),
    },
  };
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  return ((err as HttpException).getResponse() as { code: string }).code;
}

describe('NotificationsService (RF-15)', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: NotificationsService;

  beforeEach(() => {
    prisma = makePrisma();
    service = new NotificationsService(prisma as unknown as PrismaService);
  });

  it('salva tipo e dati, non il testo', async () => {
    const tx = { notification: { create: vi.fn() } };
    const notification = { recipientId: 'u1', type: 'COMPETENZA_APPROVATA' as const, payload: { skillName: 'Vue' } };
    await service.notify(notification, tx as never);
    expect(tx.notification.create).toHaveBeenCalledWith({ data: notification });
  });

  it('lista: solo le mie, dalla più recente, con il cursore se ce ne sono altre', async () => {
    prisma.notification.findMany.mockResolvedValue([row(3), row(2), row(1)]);
    const page = await service.list(ME, { limit: 2 });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { recipientId: ME },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 3,
      }),
    );
    expect(page.items.map((n) => n.id)).toEqual([row(3).id, row(2).id]);
    expect(page.items[0]).toMatchObject({ createdAt: '2026-12-14T10:03:00.000Z', readAt: null, payload: { projectTitle: 'Nido' } });
    expect(decodeCursor(page.nextCursor!)).toEqual({ createdAt: row(2).createdAt, id: row(2).id });
    expect(page.unreadCount).toBe(4);
  });

  it('ultima pagina: niente cursore', async () => {
    prisma.notification.findMany.mockResolvedValue([row(1)]);
    expect((await service.list(ME, { limit: 2 })).nextCursor).toBeNull();
  });

  it('pagina dopo il cursore e filtro "solo non lette"', async () => {
    const cursor = encodeCursor(row(2).createdAt, row(2).id);
    await service.list(ME, { cursor, unread: true });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          recipientId: ME,
          readAt: null,
          OR: [
            { createdAt: { lt: row(2).createdAt } },
            { createdAt: row(2).createdAt, id: { lt: row(2).id } },
          ],
        },
      }),
    );
  });

  it('cursore rovinato: 400', async () => {
    expect(await errorCode(service.list(ME, { cursor: 'abc' }))).toBe('INVALID_CURSOR');
  });

  it('contatore: solo le mie non lette', async () => {
    expect(await service.unreadCount(ME)).toBe(4);
    expect(prisma.notification.count).toHaveBeenCalledWith({ where: { recipientId: ME, readAt: null } });
  });

  it('segna come letta: solo una mia; di un altro 404', async () => {
    prisma.notification.findFirst.mockResolvedValueOnce(row(1, { id: N1 }));
    const n = await service.markRead(ME, N1);
    expect(prisma.notification.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: N1, recipientId: ME } }));
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { id: N1, recipientId: ME, readAt: null },
      data: { readAt: expect.any(Date) },
    });
    expect(n.readAt).not.toBeNull();

    prisma.notification.findFirst.mockResolvedValueOnce(null);
    expect(await errorCode(service.markRead(ME, N1))).toBe('NOTIFICATION_NOT_FOUND');
  });

  it('già letta: non cambia la data', async () => {
    const readAt = new Date('2026-12-13T09:00:00Z');
    prisma.notification.findFirst.mockResolvedValueOnce(row(1, { readAt }));
    const n = await service.markRead(ME, N1);
    expect(prisma.notification.updateMany).not.toHaveBeenCalled();
    expect(n.readAt).toBe('2026-12-13T09:00:00.000Z');
  });

  it('segna tutte come lette: solo le mie non lette', async () => {
    expect(await service.markAllRead(ME)).toEqual({ updated: 4 });
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { recipientId: ME, readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });
});
