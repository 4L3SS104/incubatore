import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma, ReportStatus, ReportTarget } from '@prisma/client';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { proofImageUrl } from '../profile/profile.service.js';
import { avatarUrl } from '../profile/user-chip.js';
import { projectImageUrl } from '../projects/project-rules.js';

export const reportNotFound = () => apiError(HttpStatus.NOT_FOUND, 'REPORT_NOT_FOUND', 'Segnalazione non trovata');

/** Messaggi prima di quello segnalato che l'admin può leggere (mai la chat intera). */
export const MESSAGES_BEFORE = 5;
const LABEL_MAX = 60;

type TargetColumns = { projectId: string | null; reportedUserId: string | null; proofId: string | null; messageId: string | null };

/** Il contenuto di una segnalazione: colonna e id (il CHECK del DB garantisce che ce n'è uno solo). */
export function targetOf(r: TargetColumns & { targetType: ReportTarget }): { column: keyof TargetColumns; id: string } {
  const column = ({ PROGETTO: 'projectId', PROFILO: 'reportedUserId', PROVA: 'proofId', MESSAGGIO: 'messageId' } as const)[r.targetType];
  return { column, id: r[column]! };
}

const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;
const short = (text: string) => (text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX)}…` : text);

const queueSelect = {
  id: true,
  targetType: true,
  projectId: true,
  reportedUserId: true,
  proofId: true,
  messageId: true,
  reason: true,
  status: true,
  createdAt: true,
  project: { select: { title: true, hiddenAt: true } },
  reportedUser: { select: { firstName: true, lastName: true, profileHiddenAt: true } },
  proof: { select: { title: true, hiddenAt: true } },
  message: { select: { body: true, hiddenAt: true } },
} satisfies Prisma.ReportSelect;
type QueueRow = Prisma.ReportGetPayload<{ select: typeof queueSelect }>;

function labelOf(r: QueueRow): { label: string; hidden: boolean } {
  if (r.project) return { label: r.project.title, hidden: r.project.hiddenAt !== null };
  if (r.reportedUser) return { label: fullName(r.reportedUser), hidden: r.reportedUser.profileHiddenAt !== null };
  if (r.proof) return { label: r.proof.title, hidden: r.proof.hiddenAt !== null };
  if (r.message) return { label: short(r.message.body ?? '(allegato)'), hidden: r.message.hiddenAt !== null };
  return { label: '', hidden: false };
}

export interface QueueItem {
  targetType: ReportTarget;
  targetId: string;
  label: string;
  hidden: boolean;
  count: number;
  latestReportId: string;
  latestReason: string;
  latestAt: string;
}

export interface PreviewMessage {
  id: string;
  sender: string;
  body: string | null;
  createdAt: string;
  hidden: boolean;
  reported: boolean;
  attachments: string[];
}

/**
 * RF-16, AD6: coda e dettaglio delle segnalazioni per l'admin.
 * La coda ha una riga per contenuto (con quante segnalazioni ha); il dettaglio mostra il contenuto e chi l'ha segnalato.
 * Di un messaggio della chat l'admin vede solo quel messaggio e i 5 precedenti, e gli allegati solo del segnalato.
 */
@Injectable()
export class ReportsAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async list(filter: { status?: ReportStatus; targetType?: ReportTarget }): Promise<QueueItem[]> {
    const rows = await this.prisma.report.findMany({
      where: { status: filter.status ?? 'APERTA', ...(filter.targetType ? { targetType: filter.targetType } : {}) },
      select: queueSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    // Le righe arrivano dalla più recente: la prima di ogni contenuto è la sua segnalazione più recente.
    const byTarget = new Map<string, QueueItem>();
    for (const r of rows) {
      const { id } = targetOf(r);
      const key = `${r.targetType}:${id}`;
      const item = byTarget.get(key);
      if (item) {
        item.count += 1;
        continue;
      }
      byTarget.set(key, {
        targetType: r.targetType,
        targetId: id,
        ...labelOf(r),
        count: 1,
        latestReportId: r.id,
        latestReason: r.reason,
        latestAt: r.createdAt.toISOString(),
      });
    }
    return [...byTarget.values()];
  }

  async detail(reportId: string) {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      select: { id: true, targetType: true, projectId: true, reportedUserId: true, proofId: true, messageId: true },
    });
    if (!report) throw reportNotFound();
    const { column, id } = targetOf(report);

    const all = await this.prisma.report.findMany({
      where: { [column]: id },
      select: {
        id: true,
        reason: true,
        details: true,
        status: true,
        createdAt: true,
        reporter: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    const reports = all.map((r) => ({
      id: r.id,
      reason: r.reason,
      details: r.details,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      reporter: { id: r.reporter.id, name: fullName(r.reporter) },
    }));

    return { targetType: report.targetType, targetId: id, ...(await this.preview(report.targetType, id)), reports };
  }

  /** Anteprima del contenuto e il suo autore (a cui si può sospendere l'account). */
  private async preview(type: ReportTarget, id: string) {
    const author = (u: { id: string; firstName: string; lastName: string; status: string }) => ({
      id: u.id,
      name: fullName(u),
      status: u.status,
    });
    const person = { select: { id: true, firstName: true, lastName: true, status: true } } as const;

    switch (type) {
      case 'PROGETTO': {
        const p = await this.prisma.project.findUnique({
          where: { id },
          select: { id: true, title: true, description: true, imagePath: true, hiddenAt: true, deletedAt: true, owner: person },
        });
        if (!p) throw reportNotFound();
        return {
          hidden: p.hiddenAt !== null,
          author: author(p.owner),
          preview: { kind: type, title: p.title, text: p.description, imageUrl: projectImageUrl(p.id, p.imagePath), messages: [] },
        };
      }
      case 'PROFILO': {
        const u = await this.prisma.user.findUnique({
          where: { id },
          select: { id: true, firstName: true, lastName: true, status: true, bio: true, avatarPath: true, profileHiddenAt: true },
        });
        if (!u) throw reportNotFound();
        return {
          hidden: u.profileHiddenAt !== null,
          author: author(u),
          preview: { kind: type, title: fullName(u), text: u.bio, imageUrl: avatarUrl({ ...u, profileHiddenAt: null }), messages: [] },
        };
      }
      case 'PROVA': {
        const pr = await this.prisma.skillProof.findUnique({
          where: { id },
          select: {
            id: true,
            title: true,
            url: true,
            imagePath: true,
            hiddenAt: true,
            userSkill: { select: { user: person, skill: { select: { name: true } } } },
          },
        });
        if (!pr) throw reportNotFound();
        return {
          hidden: pr.hiddenAt !== null,
          author: author(pr.userSkill.user),
          preview: {
            kind: type,
            title: `${pr.title} · ${pr.userSkill.skill.name}`,
            text: pr.url,
            imageUrl: proofImageUrl(pr.id, pr.imagePath),
            messages: [],
          },
        };
      }
      case 'MESSAGGIO': {
        const m = await this.prisma.message.findUnique({
          where: { id },
          select: {
            id: true,
            conversationId: true,
            body: true,
            hiddenAt: true,
            createdAt: true,
            sender: person,
            attachments: { select: { id: true, originalName: true } },
          },
        });
        if (!m) throw reportNotFound();
        const before = await this.prisma.message.findMany({
          where: { conversationId: m.conversationId, createdAt: { lt: m.createdAt } },
          select: { id: true, body: true, hiddenAt: true, deletedAt: true, createdAt: true, sender: person },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: MESSAGES_BEFORE,
        });
        const messages: PreviewMessage[] = [
          ...before.reverse().map((b) => ({
            id: b.id,
            sender: fullName(b.sender),
            body: b.deletedAt ? null : b.body,
            createdAt: b.createdAt.toISOString(),
            hidden: b.hiddenAt !== null,
            reported: false,
            attachments: [],
          })),
          {
            id: m.id,
            sender: fullName(m.sender),
            body: m.body,
            createdAt: m.createdAt.toISOString(),
            hidden: m.hiddenAt !== null,
            reported: true,
            attachments: m.attachments.map((a) => a.originalName),
          },
        ];
        return {
          hidden: m.hiddenAt !== null,
          author: author(m.sender),
          preview: { kind: type, title: fullName(m.sender), text: m.body, imageUrl: null, messages },
        };
      }
    }
  }
}
