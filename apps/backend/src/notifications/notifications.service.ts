import { Injectable } from '@nestjs/common';
import type { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

export interface NewNotification {
  recipientId: string;
  type: NotificationType;
  /** Dati per comporre il testo nel frontend (vue-i18n): nel DB non va mai il testo. */
  payload: Prisma.InputJsonValue;
}

/**
 * Creazione delle notifiche in campanella (RF-15).
 * Si può passare il client di una transazione, così la notifica parte solo se l'azione riesce.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notify(notification: NewNotification, tx: Prisma.TransactionClient = this.prisma): Promise<void> {
    await tx.notification.create({ data: notification });
  }
}
