import { HttpStatus, Injectable } from '@nestjs/common';
import type { NotificationType, Prisma } from '@prisma/client';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { decodeCursor, encodeCursor } from '../projects/project-rules.js';
import type { NotificationDto, NotificationsPageDto } from './dto/notifications.dto.js';

export const NOTIFICATIONS_PAGE_SIZE = 20;

export interface NewNotification {
  recipientId: string;
  type: NotificationType;
  /** Dati per comporre il testo nel frontend (vue-i18n): nel DB non va mai il testo. */
  payload: Prisma.InputJsonValue;
}

/**
 * Notifiche in campanella (RF-15). Gli altri servizi le creano con `notify` (si può passare il client
 * di una transazione, così la notifica parte solo se l'azione riesce); ognuno legge e segna come lette solo le sue.
 * Nel DB solo tipo e dati: il testo lo compone il frontend.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notify(notification: NewNotification, tx: Prisma.TransactionClient = this.prisma): Promise<void> {
    await tx.notification.create({ data: notification });
  }

  /** Le mie notifiche, dalla più recente, a pagine (cursore su data e id). */
  async list(
    userId: string,
    query: { cursor?: string; limit?: number; unread?: boolean },
  ): Promise<NotificationsPageDto> {
    const limit = query.limit ?? NOTIFICATIONS_PAGE_SIZE;
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    const where: Prisma.NotificationWhereInput = {
      recipientId: userId,
      ...(query.unread ? { readAt: null } : {}),
      ...(after
        ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] }
        : {}),
    };
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        select: { id: true, type: true, payload: true, readAt: true, createdAt: true },
      }),
      this.unreadCount(userId),
    ]);
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map(toNotification),
      nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null,
      unreadCount,
    };
  }

  unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { recipientId: userId, readAt: null } });
  }

  /** Segna come letta una mia notifica (se lo era già, non cambia la data). Di un altro: 404. */
  async markRead(userId: string, id: string): Promise<NotificationDto> {
    const found = await this.prisma.notification.findFirst({
      where: { id, recipientId: userId },
      select: { id: true, type: true, payload: true, readAt: true, createdAt: true },
    });
    if (!found) throw apiError(HttpStatus.NOT_FOUND, 'NOTIFICATION_NOT_FOUND', 'Notifica non trovata');
    if (found.readAt) return toNotification(found);
    const readAt = new Date();
    await this.prisma.notification.updateMany({ where: { id, recipientId: userId, readAt: null }, data: { readAt } });
    return toNotification({ ...found, readAt });
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const { count } = await this.prisma.notification.updateMany({
      where: { recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: count };
  }
}

function toNotification(row: {
  id: string;
  type: NotificationType;
  payload: Prisma.JsonValue;
  readAt: Date | null;
  createdAt: Date;
}): NotificationDto {
  const payload = row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload) ? row.payload : {};
  return {
    id: row.id,
    type: row.type,
    payload: payload as Record<string, unknown>,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
