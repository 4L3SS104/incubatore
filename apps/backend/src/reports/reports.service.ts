import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, type ReportStatus, type ReportTarget } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProjectAccess } from '../projects/project-access.js';

export const targetNotFound = () => apiError(HttpStatus.NOT_FOUND, 'TARGET_NOT_FOUND', 'Contenuto non trovato');
export const cannotReportOwn = () =>
  apiError(HttpStatus.CONFLICT, 'CANNOT_REPORT_OWN', 'Non si può segnalare un proprio contenuto');
export const alreadyReported = () =>
  apiError(HttpStatus.CONFLICT, 'ALREADY_REPORTED', 'Hai già segnalato questo contenuto: la segnalazione è in esame');

export interface NewReport {
  targetType: ReportTarget;
  targetId: string;
  reason: string;
  details?: string;
}

/** Colonna della segnalazione per ogni tipo di contenuto (il CHECK del DB vuole solo quella valorizzata). */
const COLUMN = {
  PROGETTO: 'projectId',
  PROFILO: 'reportedUserId',
  PROVA: 'proofId',
  MESSAGGIO: 'messageId',
} as const satisfies Record<ReportTarget, keyof Prisma.ReportUncheckedCreateInput>;

/**
 * RF-16: segnalazioni. Si segnala un contenuto che si può vedere e che non è proprio; l'admin non segnala
 * (le gestisce). Una sola segnalazione aperta per contenuto e persona: controllo qui e indice unico nel DB.
 */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthUser, input: NewReport): Promise<{ id: string; status: ReportStatus }> {
    if (user.role === 'ADMIN') throw apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', "L'amministrazione non segnala i contenuti");

    const authorId = await this.authorOf(input.targetType, input.targetId, user);
    if (authorId === user.id) throw cannotReportOwn();

    const target = { [COLUMN[input.targetType]]: input.targetId };
    const open = await this.prisma.report.findFirst({
      where: { reporterId: user.id, status: 'APERTA', ...target },
      select: { id: true },
    });
    if (open) throw alreadyReported();

    try {
      return await this.prisma.report.create({
        data: {
          reporterId: user.id,
          targetType: input.targetType,
          reason: input.reason,
          details: input.details?.trim() || null,
          ...target,
        },
        select: { id: true, status: true },
      });
    } catch (err) {
      // Due segnalazioni nello stesso momento: la seconda la ferma l'indice unico parziale.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw alreadyReported();
      throw err;
    }
  }

  /** Autore del contenuto, se chi segnala lo può vedere; altrimenti 404 (non diciamo che esiste). */
  private async authorOf(type: ReportTarget, id: string, viewer: AuthUser): Promise<string> {
    switch (type) {
      case 'PROGETTO': {
        const project = await this.prisma.project.findUnique({
          where: { id },
          select: { id: true, ownerId: true, deletedAt: true, hiddenAt: true },
        });
        if (!project || !ProjectAccess.canSee(project, viewer)) throw targetNotFound();
        return project.ownerId;
      }
      case 'PROFILO': {
        const person = await this.prisma.user.findUnique({
          where: { id },
          select: { id: true, role: true, status: true, profileHiddenAt: true },
        });
        // Profili visibili: Studenti e Docenti attivi; un profilo già nascosto non si vede più (solo il nome).
        if (!person || person.role === 'ADMIN' || person.status !== 'ATTIVO' || person.profileHiddenAt) throw targetNotFound();
        return person.id;
      }
      case 'PROVA': {
        const proof = await this.prisma.skillProof.findUnique({
          where: { id },
          select: { id: true, hiddenAt: true, userSkill: { select: { userId: true } } },
        });
        if (!proof || proof.hiddenAt) throw targetNotFound();
        return proof.userSkill.userId;
      }
      case 'MESSAGGIO': {
        const message = await this.prisma.message.findUnique({
          where: { id },
          select: {
            id: true,
            senderId: true,
            deletedAt: true,
            hiddenAt: true,
            conversation: { select: { participants: { select: { userId: true } } } },
          },
        });
        // Si segnala solo un messaggio di una propria chat, non eliminato e non già nascosto.
        const inChat = message?.conversation.participants.some((p) => p.userId === viewer.id);
        if (!message || !inChat || message.deletedAt || message.hiddenAt) throw targetNotFound();
        return message.senderId;
      }
    }
  }
}
