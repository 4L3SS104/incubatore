import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { rolePayload } from './applications.service.js';

const roleRef = { select: { id: true, title: true, project: { select: { id: true, title: true } } } } as const;

/**
 * Scadenza a 14 giorni (RF-10, RF-11): ogni ora le richieste IN_ATTESA oltre `expiresAt` diventano SCADUTA
 * e partono le notifiche (CANDIDATURA_SCADUTA al candidato, INVITO_SCADUTO a invitato e a chi ha invitato).
 * Nel frattempo le API mostrano già lo stato effettivo (`effectiveStatus`).
 */
@Injectable()
export class RequestExpiryService {
  private readonly logger = new Logger(RequestExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR, { name: 'request-expiry' })
  async run(): Promise<void> {
    try {
      const { applications, invitations } = await this.expire();
      if (applications + invitations > 0) {
        this.logger.log(`Scadute ${applications} candidature e ${invitations} inviti`);
      }
    } catch (err) {
      this.logger.error('Scadenza delle richieste non riuscita', err as Error);
    }
  }

  /** Una transazione per richiesta: se una fallisce le altre scadono lo stesso. */
  async expire(now: Date = new Date()): Promise<{ applications: number; invitations: number }> {
    const due = { status: 'IN_ATTESA' as const, expiresAt: { lte: now } };
    let applications = 0;
    let invitations = 0;

    const apps = await this.prisma.application.findMany({
      where: due,
      select: { id: true, applicantId: true, role: roleRef },
      take: 1000,
    });
    for (const a of apps) {
      const done = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.application.updateMany({ where: { id: a.id, ...due }, data: { status: 'SCADUTA' } });
        if (count === 0) return false;
        await this.notifications.notify(
          { recipientId: a.applicantId, type: 'CANDIDATURA_SCADUTA', payload: { applicationId: a.id, ...rolePayload(a.role) } },
          tx,
        );
        return true;
      });
      if (done) applications++;
    }

    const invs = await this.prisma.invitation.findMany({
      where: due,
      select: { id: true, inviteeId: true, inviterId: true, role: roleRef },
      take: 1000,
    });
    for (const i of invs) {
      const done = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.invitation.updateMany({ where: { id: i.id, ...due }, data: { status: 'SCADUTA' } });
        if (count === 0) return false;
        const payload = { invitationId: i.id, ...rolePayload(i.role) };
        await this.notifications.notify({ recipientId: i.inviteeId, type: 'INVITO_SCADUTO', payload }, tx);
        await this.notifications.notify({ recipientId: i.inviterId, type: 'INVITO_SCADUTO', payload }, tx);
        return true;
      });
      if (done) invitations++;
    }
    return { applications, invitations };
  }
}
