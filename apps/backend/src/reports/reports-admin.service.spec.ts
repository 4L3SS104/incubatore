import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUsersService } from '../admin/users.service.js';
import type { AuditLogService } from '../audit/audit-log.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ReportsAdminService } from './reports-admin.service.js';

const at = (iso: string) => new Date(iso);
const reporter = (id: string, firstName: string) => ({ id, firstName, lastName: 'Rossi' });

/** Riga di una segnalazione come la legge la coda. */
function row(over: Record<string, unknown> = {}) {
  return {
    id: 'r1',
    targetType: 'PROGETTO',
    projectId: 'p1',
    reportedUserId: null,
    proofId: null,
    messageId: null,
    reason: 'SPAM',
    status: 'APERTA',
    createdAt: at('2026-12-14T10:00:00Z'),
    project: { title: 'Bot orari treni', hiddenAt: null },
    reportedUser: null,
    proof: null,
    message: null,
    ...over,
  };
}

function setup() {
  const prisma = {
    report: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 2 }) },
    project: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    user: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    skillProof: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    message: { findUnique: vi.fn(), findMany: vi.fn().mockResolvedValue([]), update: vi.fn() },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  const audit = { record: vi.fn() };
  const users = { suspend: vi.fn() };
  const admin = new ReportsAdminService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditLogService,
    users as unknown as AdminUsersService,
  );
  return { prisma, audit, users, admin };
}

async function failure(promise: Promise<unknown>): Promise<{ status: number; code: string }> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  const http = err as HttpException;
  return { status: http.getStatus(), code: (http.getResponse() as { code: string }).code };
}

describe('ReportsAdminService.list (RF-16)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => (s = setup()));

  it('coda: una riga per contenuto, con quante segnalazioni ha, la più recente e un’etichetta', async () => {
    s.prisma.report.findMany.mockResolvedValue([
      row({ id: 'r3', reason: 'FALSO_O_INGANNEVOLE', createdAt: at('2026-12-15T09:00:00Z') }),
      row({
        id: 'r2',
        targetType: 'PROFILO',
        projectId: null,
        reportedUserId: 'u9',
        project: null,
        reportedUser: { firstName: 'Davide', lastName: 'Romano', profileHiddenAt: null },
        createdAt: at('2026-12-14T12:00:00Z'),
      }),
      row({ id: 'r1' }),
    ]);

    const queue = await s.admin.list({});

    // Di default le segnalazioni aperte, dalla più recente.
    expect(s.prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'APERTA' }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] }),
    );
    expect(queue).toEqual([
      {
        targetType: 'PROGETTO',
        targetId: 'p1',
        label: 'Bot orari treni',
        hidden: false,
        count: 2,
        latestReportId: 'r3',
        latestReason: 'FALSO_O_INGANNEVOLE',
        latestAt: '2026-12-15T09:00:00.000Z',
      },
      {
        targetType: 'PROFILO',
        targetId: 'u9',
        label: 'Davide Romano',
        hidden: false,
        count: 1,
        latestReportId: 'r2',
        latestReason: 'SPAM',
        latestAt: '2026-12-14T12:00:00.000Z',
      },
    ]);
  });

  it('filtri per stato e tipo; etichette di prova e messaggio (inizio del testo)', async () => {
    s.prisma.report.findMany.mockResolvedValue([
      row({ targetType: 'PROVA', projectId: null, proofId: 'pr1', project: null, proof: { title: 'Portfolio', hiddenAt: at('2026-12-15T08:00:00Z') } }),
      row({
        id: 'r4',
        targetType: 'MESSAGGIO',
        projectId: null,
        messageId: 'm1',
        project: null,
        message: { body: 'x'.repeat(80), hiddenAt: null },
      }),
    ]);
    const queue = await s.admin.list({ status: 'CONTENUTO_NASCOSTO', targetType: 'PROVA' });
    expect(s.prisma.report.findMany.mock.calls[0][0].where).toEqual({ status: 'CONTENUTO_NASCOSTO', targetType: 'PROVA' });
    expect(queue.map((q) => [q.label, q.hidden])).toEqual([
      ['Portfolio', true],
      [`${'x'.repeat(60)}…`, false],
    ]);
  });
});

describe('ReportsAdminService.detail (RF-16)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => (s = setup()));

  const reportsOn = [
    { id: 'r3', reason: 'SPAM', details: 'Link sospetti', status: 'APERTA', createdAt: at('2026-12-15T09:00:00Z'), reporter: reporter('u1', 'Marco') },
    { id: 'r1', reason: 'ALTRO', details: null, status: 'APERTA', createdAt: at('2026-12-14T10:00:00Z'), reporter: reporter('u2', 'Giulia') },
  ];

  it('progetto: tutte le segnalazioni sullo stesso contenuto, anteprima e autore', async () => {
    s.prisma.report.findUnique.mockResolvedValue({ id: 'r1', targetType: 'PROGETTO', projectId: 'p1', reportedUserId: null, proofId: null, messageId: null });
    s.prisma.report.findMany.mockResolvedValue(reportsOn);
    s.prisma.project.findUnique.mockResolvedValue({
      id: 'p1',
      title: 'Bot orari treni',
      description: 'Ritardi dei treni',
      imagePath: 'projects/abc.jpg',
      hiddenAt: null,
      deletedAt: null,
      owner: { id: 'u9', firstName: 'Paolo', lastName: 'Galli', status: 'ATTIVO' },
    });

    const d = await s.admin.detail('r1');

    expect(s.prisma.report.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { projectId: 'p1' } }));
    expect(d).toEqual({
      targetType: 'PROGETTO',
      targetId: 'p1',
      hidden: false,
      author: { id: 'u9', name: 'Paolo Galli', status: 'ATTIVO' },
      reports: [
        { id: 'r3', reason: 'SPAM', details: 'Link sospetti', status: 'APERTA', createdAt: '2026-12-15T09:00:00.000Z', reporter: { id: 'u1', name: 'Marco Rossi' } },
        { id: 'r1', reason: 'ALTRO', details: null, status: 'APERTA', createdAt: '2026-12-14T10:00:00.000Z', reporter: { id: 'u2', name: 'Giulia Rossi' } },
      ],
      preview: {
        kind: 'PROGETTO',
        title: 'Bot orari treni',
        text: 'Ritardi dei treni',
        imageUrl: expect.stringContaining('/api/projects/p1/image?v=abc&exp='),
        messages: [],
      },
    });
  });

  it('messaggio: solo il messaggio segnalato e i 5 precedenti della stessa chat (mai la chat intera)', async () => {
    s.prisma.report.findUnique.mockResolvedValue({ id: 'r1', targetType: 'MESSAGGIO', projectId: null, reportedUserId: null, proofId: null, messageId: 'm9' });
    s.prisma.report.findMany.mockResolvedValue(reportsOn);
    const sender = (firstName: string) => ({ id: firstName, firstName, lastName: 'X', status: 'ATTIVO' });
    s.prisma.message.findUnique.mockResolvedValue({
      id: 'm9',
      conversationId: 'c1',
      body: 'Messaggio offensivo',
      hiddenAt: null,
      createdAt: at('2026-12-15T10:00:00Z'),
      sender: sender('Davide'),
      attachments: [{ id: 'a1', originalName: 'foto.jpg' }],
    });
    // Dal più recente: la query prende i 5 prima del segnalato; nell'anteprima vanno in ordine di tempo.
    s.prisma.message.findMany.mockResolvedValue(
      [5, 4, 3, 2, 1].map((n) => ({
        id: `m${n}`,
        body: `prima ${n}`,
        hiddenAt: null,
        deletedAt: null,
        createdAt: at(`2026-12-15T09:0${n}:00Z`),
        sender: sender(n % 2 ? 'Marco' : 'Davide'),
      })),
    );

    const d = await s.admin.detail('r1');

    expect(s.prisma.message.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { conversationId: 'c1', createdAt: { lt: at('2026-12-15T10:00:00Z') } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 5,
      }),
    );
    expect(d.author).toEqual({ id: 'Davide', name: 'Davide X', status: 'ATTIVO' });
    expect(d.preview.messages.map((m) => [m.id, m.reported])).toEqual([
      ['m1', false],
      ['m2', false],
      ['m3', false],
      ['m4', false],
      ['m5', false],
      ['m9', true],
    ]);
    // Gli allegati solo del messaggio segnalato.
    expect(d.preview.messages.at(-1)?.attachments).toEqual(['foto.jpg']);
    expect(d.preview.messages[0].attachments).toEqual([]);
  });

  it('segnalazione inesistente: 404', async () => {
    s.prisma.report.findUnique.mockResolvedValue(null);
    expect(await failure(s.admin.detail('r404'))).toEqual({ status: 404, code: 'REPORT_NOT_FOUND' });
  });
});

describe('ReportsAdminService, azioni (RF-16)', () => {
  let s: ReturnType<typeof setup>;
  const ADMIN = 'admin-1';
  const handled = (status: string, note: string | null) => ({
    where: { projectId: 'p1', status: 'APERTA' },
    data: { status, handledById: ADMIN, handledAt: expect.any(Date), resolutionNote: note },
  });

  beforeEach(() => {
    s = setup();
    s.prisma.report.findUnique.mockResolvedValue({ id: 'r1', targetType: 'PROGETTO', projectId: 'p1', reportedUserId: null, proofId: null, messageId: null });
    s.prisma.project.findUnique.mockResolvedValue({ id: 'p1', ownerId: 'u9', hiddenAt: null });
    s.prisma.user.findUnique.mockResolvedValue({ id: 'p1', profileHiddenAt: null });
    s.prisma.skillProof.findUnique.mockResolvedValue({ hiddenAt: null, userSkill: { userId: 'u9' } });
    s.prisma.message.findUnique.mockResolvedValue({ senderId: 'u9', hiddenAt: null });
  });

  it('Archivia: tutte le segnalazioni aperte sul contenuto, log SEGNALAZIONE_GESTITA', async () => {
    await s.admin.archive(ADMIN, 'r1', 'Non viola le regole');
    expect(s.prisma.report.updateMany).toHaveBeenCalledWith(handled('ARCHIVIATA', 'Non viola le regole'));
    expect(s.audit.record).toHaveBeenCalledWith(
      {
        adminId: ADMIN,
        action: 'SEGNALAZIONE_GESTITA',
        targetType: 'project',
        targetId: 'p1',
        reason: 'Non viola le regole',
        details: { outcome: 'ARCHIVIATA', reports: 2 },
      },
      s.prisma,
    );
    expect(s.prisma.project.update).not.toHaveBeenCalled();
  });

  it('Archivia senza motivo: va bene (nota vuota)', async () => {
    await s.admin.archive(ADMIN, 'r1');
    expect(s.prisma.report.updateMany).toHaveBeenCalledWith(handled('ARCHIVIATA', null));
  });

  it('nessuna segnalazione aperta sul contenuto (già gestite): 409, niente log', async () => {
    s.prisma.report.updateMany.mockResolvedValue({ count: 0 });
    expect(await failure(s.admin.archive(ADMIN, 'r1'))).toEqual({ status: 409, code: 'REPORT_ALREADY_HANDLED' });
    expect(s.audit.record).not.toHaveBeenCalled();
  });

  it.each([
    ['PROGETTO', { projectId: 'p1' }, 'project', 'hiddenAt'],
    ['PROFILO', { reportedUserId: 'p1' }, 'user', 'profileHiddenAt'],
    ['PROVA', { proofId: 'p1' }, 'skillProof', 'hiddenAt'],
    ['MESSAGGIO', { messageId: 'p1' }, 'message', 'hiddenAt'],
  ] as const)('Nascondi %s: data di moderazione, segnalazioni CONTENUTO_NASCOSTO, log con il motivo', async (type, column, model, field) => {
    s.prisma.report.findUnique.mockResolvedValue({ id: 'r1', targetType: type, projectId: null, reportedUserId: null, proofId: null, messageId: null, ...column });
    await s.admin.hide(ADMIN, 'r1', 'Contenuto offensivo');
    expect(s.prisma[model].update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { [field]: expect.any(Date) } });
    expect(s.prisma.report.updateMany).toHaveBeenCalledWith({
      where: { ...column, status: 'APERTA' },
      data: { status: 'CONTENUTO_NASCOSTO', handledById: ADMIN, handledAt: expect.any(Date), resolutionNote: 'Contenuto offensivo' },
    });
    expect(s.audit.record.mock.calls[0][0]).toMatchObject({ action: 'CONTENUTO_NASCOSTO', targetId: 'p1', reason: 'Contenuto offensivo' });
  });

  it('Sospendi autore: la sospensione di RF-03 (motivo), poi segnalazioni AUTORE_SOSPESO e log', async () => {
    await s.admin.suspendAuthor(ADMIN, 'r1', 'Spam ripetuto');
    expect(s.users.suspend).toHaveBeenCalledWith(ADMIN, 'u9', 'Spam ripetuto');
    expect(s.prisma.report.updateMany).toHaveBeenCalledWith(handled('AUTORE_SOSPESO', 'Spam ripetuto'));
    expect(s.audit.record.mock.calls[0][0]).toMatchObject({ action: 'SEGNALAZIONE_GESTITA', details: { outcome: 'AUTORE_SOSPESO', reports: 2 } });
  });

  it('Sospendi autore: se la sospensione non va (es. ultimo admin), le segnalazioni restano aperte', async () => {
    s.users.suspend.mockRejectedValue(new HttpException({ code: 'LAST_ADMIN' }, 409));
    await expect(s.admin.suspendAuthor(ADMIN, 'r1', 'x')).rejects.toBeInstanceOf(HttpException);
    expect(s.prisma.report.updateMany).not.toHaveBeenCalled();
  });

  it('Ripristina: toglie la data di moderazione e scrive CONTENUTO_RIPRISTINATO; se non era nascosto, 409', async () => {
    s.prisma.project.findUnique.mockResolvedValue({ id: 'p1', ownerId: 'u9', hiddenAt: new Date() });
    await s.admin.restore(ADMIN, 'r1', 'Segnalazione sbagliata');
    expect(s.prisma.project.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { hiddenAt: null } });
    expect(s.audit.record.mock.calls[0][0]).toMatchObject({ action: 'CONTENUTO_RIPRISTINATO', targetType: 'project', targetId: 'p1', reason: 'Segnalazione sbagliata' });

    s.prisma.project.findUnique.mockResolvedValue({ id: 'p1', ownerId: 'u9', hiddenAt: null });
    expect(await failure(s.admin.restore(ADMIN, 'r1', 'x'))).toEqual({ status: 409, code: 'NOT_HIDDEN' });
  });

  it('segnalazione inesistente: 404 per tutte le azioni', async () => {
    s.prisma.report.findUnique.mockResolvedValue(null);
    for (const action of [() => s.admin.archive(ADMIN, 'r9'), () => s.admin.hide(ADMIN, 'r9', 'x'), () => s.admin.suspendAuthor(ADMIN, 'r9', 'x'), () => s.admin.restore(ADMIN, 'r9', 'x')]) {
      expect((await failure(action())).code).toBe('REPORT_NOT_FOUND');
    }
  });
});

describe('ReportsAdminService, moderazione diretta senza segnalazione (RF-16)', () => {
  let s: ReturnType<typeof setup>;
  const ADMIN = 'admin-1';

  beforeEach(() => {
    s = setup();
    s.prisma.report.updateMany.mockResolvedValue({ count: 0 });
    s.prisma.project.findUnique.mockResolvedValue({ ownerId: 'u9', hiddenAt: null, deletedAt: null });
    s.prisma.user.findUnique.mockResolvedValue({ id: 'c1', profileHiddenAt: null });
    s.prisma.skillProof.findUnique.mockResolvedValue({ hiddenAt: null, userSkill: { userId: 'u9' } });
  });

  it.each([
    ['PROGETTO', 'project', 'hiddenAt', 'projectId', 'project'],
    ['PROFILO', 'user', 'profileHiddenAt', 'reportedUserId', 'user'],
    ['PROVA', 'skillProof', 'hiddenAt', 'proofId', 'proof'],
  ] as const)('Nascondi %s: funziona senza segnalazioni e va nel log con il motivo', async (type, model, field, column, auditType) => {
    await s.admin.hideContent(ADMIN, type, 'c1', 'Contenuto offensivo');
    expect(s.prisma[model].updateMany).toHaveBeenCalledWith({ where: { id: 'c1', [field]: null }, data: { [field]: expect.any(Date) } });
    // Se c'erano segnalazioni aperte sullo stesso contenuto, sono gestite anche loro.
    expect(s.prisma.report.updateMany).toHaveBeenCalledWith({
      where: { [column]: 'c1', status: 'APERTA' },
      data: { status: 'CONTENUTO_NASCOSTO', handledById: ADMIN, handledAt: expect.any(Date), resolutionNote: 'Contenuto offensivo' },
    });
    expect(s.audit.record).toHaveBeenCalledWith(
      { adminId: ADMIN, action: 'CONTENUTO_NASCOSTO', targetType: auditType, targetId: 'c1', reason: 'Contenuto offensivo', details: { reports: 0 } },
      s.prisma,
    );
  });

  it('Ripristina: toglie la data e scrive CONTENUTO_RIPRISTINATO', async () => {
    await s.admin.restoreContent(ADMIN, 'PROGETTO', 'c1', 'Errore');
    expect(s.prisma.project.updateMany).toHaveBeenCalledWith({ where: { id: 'c1', hiddenAt: { not: null } }, data: { hiddenAt: null } });
    expect(s.prisma.report.updateMany).not.toHaveBeenCalled();
    expect(s.audit.record.mock.calls[0][0]).toMatchObject({ action: 'CONTENUTO_RIPRISTINATO', targetId: 'c1', reason: 'Errore' });
  });

  it('già nascosto o non nascosto (anche con due admin insieme): 409, niente log', async () => {
    s.prisma.project.updateMany.mockResolvedValue({ count: 0 });
    expect(await failure(s.admin.hideContent(ADMIN, 'PROGETTO', 'c1', 'x'))).toEqual({ status: 409, code: 'ALREADY_HIDDEN' });
    expect(await failure(s.admin.restoreContent(ADMIN, 'PROGETTO', 'c1', 'x'))).toEqual({ status: 409, code: 'NOT_HIDDEN' });
    expect(s.audit.record).not.toHaveBeenCalled();
  });

  it('contenuto inesistente o progetto eliminato: 404', async () => {
    s.prisma.project.findUnique.mockResolvedValue({ ownerId: 'u9', hiddenAt: null, deletedAt: new Date() });
    s.prisma.skillProof.findUnique.mockResolvedValue(null);
    expect(await failure(s.admin.hideContent(ADMIN, 'PROGETTO', 'c1', 'x'))).toEqual({ status: 404, code: 'TARGET_NOT_FOUND' });
    expect(await failure(s.admin.hideContent(ADMIN, 'PROVA', 'c1', 'x'))).toEqual({ status: 404, code: 'TARGET_NOT_FOUND' });
  });
});
