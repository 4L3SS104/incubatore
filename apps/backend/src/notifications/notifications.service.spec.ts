import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from './notifications.service.js';

describe('NotificationsService', () => {
  it('salva tipo e dati, non il testo', async () => {
    const tx = { notification: { create: vi.fn() } };
    const service = new NotificationsService({} as PrismaService);
    const notification = { recipientId: 'u1', type: 'COMPETENZA_APPROVATA' as const, payload: { skillName: 'Vue' } };

    await service.notify(notification, tx as never);

    expect(tx.notification.create).toHaveBeenCalledWith({ data: notification });
  });
});
