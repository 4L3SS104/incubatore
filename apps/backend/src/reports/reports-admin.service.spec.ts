import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
    report: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn() },
    project: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    skillProof: { findUnique: vi.fn() },
    message: { findUnique: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
  };
  return { prisma, admin: new ReportsAdminService(prisma as unknown as PrismaService) };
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
        imageUrl: '/api/projects/p1/image?v=abc',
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
