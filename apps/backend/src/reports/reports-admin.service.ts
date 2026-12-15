import { HttpStatus, Injectable } from '@nestjs/common';
import type { AdminAction, Prisma, ReportStatus, ReportTarget } from '@prisma/client';
import { AdminUsersService } from '../admin/users.service.js';
import { AuditLogService } from '../audit/audit-log.service.js';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { proofImageUrl } from '../profile/profile.service.js';
import { avatarUrl } from '../profile/user-chip.js';
import { projectImageUrl } from '../projects/project-rules.js';
import type { DirectTarget } from './dto/reports.dto.js';
import { targetNotFound } from './reports.service.js';

export const reportNotFound = () => apiError(HttpStatus.NOT_FOUND, 'REPORT_NOT_FOUND', 'Segnalazione non trovata');
export const alreadyHandled = () =>
  apiError(HttpStatus.CONFLICT, 'REPORT_ALREADY_HANDLED', 'Le segnalazioni su questo contenuto sono già state gestite');
export const alreadyHidden = () => apiError(HttpStatus.CONFLICT, 'ALREADY_HIDDEN', 'Il contenuto è già nascosto');
export const notHidden = () => apiError(HttpStatus.CONFLICT, 'NOT_HIDDEN', 'Il contenuto non è nascosto');

type Tx = Prisma.TransactionClient;

/** Il contenuto su cui agisce l'admin. */
interface Target {
  type: ReportTarget;
  column: 'projectId' | 'reportedUserId' | 'proofId' | 'messageId';
  id: string;
  authorId: string;
  hidden: boolean;
}

/** `targetType` nel log admin (come "user" e "domain" di RF-03). */
const AUDIT_TARGET: Record<ReportTarget, string> = { PROGETTO: 'project', PROFILO: 'user', PROVA: 'proof', MESSAGGIO: 'message' };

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly users: AdminUsersService,
  ) {}

  // ─── Azioni: ognuna chiude tutte le segnalazioni aperte sullo stesso contenuto e va nel log admin ───

  /** Archivia: il contenuto resta com'è. Motivo facoltativo. */
  async archive(adminId: string, reportId: string, reason?: string): Promise<void> {
    const target = await this.target(reportId);
    await this.prisma.$transaction(async (tx) => {
      const count = await this.close(tx, target, 'ARCHIVIATA', adminId, reason ?? null);
      await this.log(tx, adminId, 'SEGNALAZIONE_GESTITA', target, reason ?? null, { outcome: 'ARCHIVIATA', reports: count });
    });
  }

  /** Nascondi il contenuto (per un profilo: si vedono solo nome e "Profilo non disponibile"). */
  async hide(adminId: string, reportId: string, reason: string): Promise<void> {
    const target = await this.target(reportId);
    await this.prisma.$transaction(async (tx) => {
      await this.setHidden(tx, target, new Date());
      const count = await this.close(tx, target, 'CONTENUTO_NASCOSTO', adminId, reason);
      await this.log(tx, adminId, 'CONTENUTO_NASCOSTO', target, reason, { reports: count });
    });
  }

  /**
   * Sospendi l'autore con la sospensione di RF-03 (sessioni chiuse, richieste annullate, mai l'ultimo admin).
   * Se la sospensione non va a buon fine, le segnalazioni restano aperte.
   */
  async suspendAuthor(adminId: string, reportId: string, reason: string): Promise<void> {
    const target = await this.target(reportId);
    await this.users.suspend(adminId, target.authorId, reason);
    await this.prisma.$transaction(async (tx) => {
      const count = await this.close(tx, target, 'AUTORE_SOSPESO', adminId, reason);
      await this.log(tx, adminId, 'SEGNALAZIONE_GESTITA', target, reason, { outcome: 'AUTORE_SOSPESO', reports: count });
    });
  }

  /** Ripristina un contenuto nascosto (le segnalazioni restano gestite). */
  async restore(adminId: string, reportId: string, reason: string): Promise<void> {
    const target = await this.target(reportId);
    if (!target.hidden) throw notHidden();
    await this.prisma.$transaction(async (tx) => {
      await this.setHidden(tx, target, null);
      await this.log(tx, adminId, 'CONTENUTO_RIPRISTINATO', target, reason, {});
    });
  }

  // ─── Moderazione diretta (modello dati §5: "da segnalazione o direttamente") ───

  /** Nascondi dal dettaglio del contenuto. Chiude anche le eventuali segnalazioni aperte. */
  async hideContent(adminId: string, type: DirectTarget, id: string, reason: string): Promise<void> {
    const target = await this.directTarget(type, id);
    await this.prisma.$transaction(async (tx) => {
      if (!(await this.switchHidden(tx, type, id, new Date()))) throw alreadyHidden();
      const reports = await this.closeOpen(tx, target, 'CONTENUTO_NASCOSTO', adminId, reason);
      await this.log(tx, adminId, 'CONTENUTO_NASCOSTO', target, reason, { reports });
    });
  }

  /** Ripristina dal dettaglio del contenuto. */
  async restoreContent(adminId: string, type: DirectTarget, id: string, reason: string): Promise<void> {
    const target = await this.directTarget(type, id);
    await this.prisma.$transaction(async (tx) => {
      if (!(await this.switchHidden(tx, type, id, null))) throw notHidden();
      await this.log(tx, adminId, 'CONTENUTO_RIPRISTINATO', target, reason, {});
    });
  }

  private async directTarget(type: DirectTarget, id: string): Promise<Pick<Target, 'type' | 'column' | 'id'>> {
    if (type === 'PROGETTO') {
      const p = await this.prisma.project.findUnique({ where: { id }, select: { deletedAt: true } });
      if (!p || p.deletedAt) throw targetNotFound();
      return { type, column: 'projectId', id };
    }
    if (type === 'PROFILO') {
      if (!(await this.prisma.user.findUnique({ where: { id }, select: { id: true } }))) throw targetNotFound();
      return { type, column: 'reportedUserId', id };
    }
    if (!(await this.prisma.skillProof.findUnique({ where: { id }, select: { id: true } }))) throw targetNotFound();
    return { type, column: 'proofId', id };
  }

  /** Cambia solo se lo stato è ancora l'altro: con due admin insieme agisce uno solo. `false` = niente da cambiare. */
  private async switchHidden(tx: Tx, type: DirectTarget, id: string, at: Date | null): Promise<boolean> {
    const from = at ? null : { not: null };
    const { count } =
      type === 'PROGETTO'
        ? await tx.project.updateMany({ where: { id, hiddenAt: from }, data: { hiddenAt: at } })
        : type === 'PROFILO'
          ? await tx.user.updateMany({ where: { id, profileHiddenAt: from }, data: { profileHiddenAt: at } })
          : await tx.skillProof.updateMany({ where: { id, hiddenAt: from }, data: { hiddenAt: at } });
    return count > 0;
  }

  /** Contenuto della segnalazione con il suo autore e se è già nascosto. */
  private async target(reportId: string): Promise<Target> {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      select: { id: true, targetType: true, projectId: true, reportedUserId: true, proofId: true, messageId: true },
    });
    if (!report) throw reportNotFound();
    const { column, id } = targetOf(report);
    const base = { type: report.targetType, column, id };
    switch (report.targetType) {
      case 'PROGETTO': {
        const p = await this.prisma.project.findUnique({ where: { id }, select: { ownerId: true, hiddenAt: true } });
        if (!p) throw reportNotFound();
        return { ...base, authorId: p.ownerId, hidden: p.hiddenAt !== null };
      }
      case 'PROFILO': {
        const u = await this.prisma.user.findUnique({ where: { id }, select: { id: true, profileHiddenAt: true } });
        if (!u) throw reportNotFound();
        return { ...base, authorId: u.id, hidden: u.profileHiddenAt !== null };
      }
      case 'PROVA': {
        const pr = await this.prisma.skillProof.findUnique({
          where: { id },
          select: { hiddenAt: true, userSkill: { select: { userId: true } } },
        });
        if (!pr) throw reportNotFound();
        return { ...base, authorId: pr.userSkill.userId, hidden: pr.hiddenAt !== null };
      }
      case 'MESSAGGIO': {
        const m = await this.prisma.message.findUnique({ where: { id }, select: { senderId: true, hiddenAt: true } });
        if (!m) throw reportNotFound();
        return { ...base, authorId: m.senderId, hidden: m.hiddenAt !== null };
      }
    }
  }

  private async setHidden(tx: Tx, t: Target, at: Date | null) {
    const where = { id: t.id };
    if (t.type === 'PROGETTO') await tx.project.update({ where, data: { hiddenAt: at } });
    else if (t.type === 'PROFILO') await tx.user.update({ where, data: { profileHiddenAt: at } });
    else if (t.type === 'PROVA') await tx.skillProof.update({ where, data: { hiddenAt: at } });
    else await tx.message.update({ where, data: { hiddenAt: at } });
  }

  /** Tutte le segnalazioni aperte sul contenuto → `status`. Nessuna aperta: 409 (già gestite da un altro admin). */
  private async close(tx: Tx, t: Target, status: ReportStatus, adminId: string, note: string | null): Promise<number> {
    const count = await this.closeOpen(tx, t, status, adminId, note);
    if (count === 0) throw alreadyHandled();
    return count;
  }

  private async closeOpen(
    tx: Tx,
    t: Pick<Target, 'column' | 'id'>,
    status: ReportStatus,
    adminId: string,
    note: string | null,
  ): Promise<number> {
    const { count } = await tx.report.updateMany({
      where: { [t.column]: t.id, status: 'APERTA' },
      data: { status, handledById: adminId, handledAt: new Date(), resolutionNote: note },
    });
    return count;
  }

  private log(tx: Tx, adminId: string, action: AdminAction, t: Pick<Target, 'type' | 'id'>, reason: string | null, details: Prisma.InputJsonObject) {
    return this.audit.record({ adminId, action, targetType: AUDIT_TARGET[t.type], targetId: t.id, reason, details }, tx);
  }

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
