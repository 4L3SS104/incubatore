import { HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ReportsService } from './reports.service.js';

const ME: AuthUser = { id: 'me-1', email: 'marco@studenti.itsincom.it', role: 'STUDENTE' };
const ADMIN: AuthUser = { id: 'admin-1', email: 'admin@itsincom.it', role: 'ADMIN' };
const OTHER = 'user-2';

function setup() {
  const prisma = {
    project: { findUnique: vi.fn().mockResolvedValue({ id: 'p1', ownerId: OTHER, deletedAt: null, hiddenAt: null }) },
    user: { findUnique: vi.fn().mockResolvedValue({ id: OTHER, role: 'STUDENTE', status: 'ATTIVO', profileHiddenAt: null }) },
    skillProof: { findUnique: vi.fn().mockResolvedValue({ id: 'pr1', hiddenAt: null, userSkill: { userId: OTHER } }) },
    message: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'm1',
        senderId: OTHER,
        deletedAt: null,
        hiddenAt: null,
        conversation: { participants: [{ userId: ME.id }, { userId: OTHER }] },
      }),
    },
    report: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'r1', status: 'APERTA' }),
    },
  };
  return { prisma, reports: new ReportsService(prisma as unknown as PrismaService) };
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

describe('ReportsService.create (RF-16)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => (s = setup()));

  it.each([
    ['PROGETTO', 'p1', { projectId: 'p1' }],
    ['PROFILO', OTHER, { reportedUserId: OTHER }],
    ['PROVA', 'pr1', { proofId: 'pr1' }],
    ['MESSAGGIO', 'm1', { messageId: 'm1' }],
  ] as const)('segnala un %s: la colonna giusta, il motivo e i dettagli', async (targetType, targetId, column) => {
    const res = await s.reports.create(ME, { targetType, targetId, reason: 'SPAM', details: 'Link sospetti' });
    expect(res).toEqual({ id: 'r1', status: 'APERTA' });
    expect(s.prisma.report.findFirst).toHaveBeenCalledWith({
      where: { reporterId: ME.id, status: 'APERTA', ...column },
      select: { id: true },
    });
    expect(s.prisma.report.create).toHaveBeenCalledWith({
      data: { reporterId: ME.id, targetType, reason: 'SPAM', details: 'Link sospetti', ...column },
      select: { id: true, status: true },
    });
  });

  it('dettagli vuoti: null', async () => {
    await s.reports.create(ME, { targetType: 'PROGETTO', targetId: 'p1', reason: 'ALTRO' });
    expect(s.prisma.report.create.mock.calls[0][0].data.details).toBeNull();
  });

  it("l'admin non segnala (gestisce le segnalazioni): 403", async () => {
    expect(await failure(s.reports.create(ADMIN, { targetType: 'PROGETTO', targetId: 'p1', reason: 'SPAM' }))).toEqual({
      status: 403,
      code: 'FORBIDDEN',
    });
  });

  it.each([
    ['PROGETTO', 'p1', { id: 'p1', ownerId: ME.id, deletedAt: null, hiddenAt: null }],
    ['PROFILO', ME.id, { id: ME.id, role: 'STUDENTE', status: 'ATTIVO', profileHiddenAt: null }],
    ['PROVA', 'pr1', { id: 'pr1', hiddenAt: null, userSkill: { userId: ME.id } }],
  ] as const)('il proprio contenuto non si segnala (%s): 409', async (targetType, targetId, row) => {
    const model = { PROGETTO: s.prisma.project, PROFILO: s.prisma.user, PROVA: s.prisma.skillProof }[targetType];
    model.findUnique.mockResolvedValue(row);
    expect(await failure(s.reports.create(ME, { targetType, targetId, reason: 'SPAM' }))).toEqual({
      status: 409,
      code: 'CANNOT_REPORT_OWN',
    });
    expect(s.prisma.report.create).not.toHaveBeenCalled();
  });

  it('il proprio messaggio non si segnala: 409', async () => {
    s.prisma.message.findUnique.mockResolvedValue({
      id: 'm1',
      senderId: ME.id,
      deletedAt: null,
      hiddenAt: null,
      conversation: { participants: [{ userId: ME.id }, { userId: OTHER }] },
    });
    expect((await failure(s.reports.create(ME, { targetType: 'MESSAGGIO', targetId: 'm1', reason: 'SPAM' }))).code).toBe(
      'CANNOT_REPORT_OWN',
    );
  });

  it('già segnalato da me e ancora aperto: 409 (controllo nel service)', async () => {
    s.prisma.report.findFirst.mockResolvedValue({ id: 'r0' });
    expect(await failure(s.reports.create(ME, { targetType: 'PROGETTO', targetId: 'p1', reason: 'SPAM' }))).toEqual({
      status: 409,
      code: 'ALREADY_REPORTED',
    });
    expect(s.prisma.report.create).not.toHaveBeenCalled();
  });

  it('due segnalazioni insieme: l’indice unico del DB risponde P2002 → 409', async () => {
    s.prisma.report.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'test' }),
    );
    expect((await failure(s.reports.create(ME, { targetType: 'PROGETTO', targetId: 'p1', reason: 'SPAM' }))).code).toBe(
      'ALREADY_REPORTED',
    );
  });

  it('contenuto inesistente o non visibile: 404', async () => {
    s.prisma.project.findUnique.mockResolvedValue(null);
    expect(await failure(s.reports.create(ME, { targetType: 'PROGETTO', targetId: 'p1', reason: 'SPAM' }))).toEqual({
      status: 404,
      code: 'TARGET_NOT_FOUND',
    });
    s.prisma.project.findUnique.mockResolvedValue({ id: 'p1', ownerId: OTHER, deletedAt: new Date(), hiddenAt: null });
    expect((await failure(s.reports.create(ME, { targetType: 'PROGETTO', targetId: 'p1', reason: 'SPAM' }))).code).toBe(
      'TARGET_NOT_FOUND',
    );
    // Progetto già nascosto dalla moderazione: chi non è proprietario non lo vede.
    s.prisma.project.findUnique.mockResolvedValue({ id: 'p1', ownerId: OTHER, deletedAt: null, hiddenAt: new Date() });
    expect((await failure(s.reports.create(ME, { targetType: 'PROGETTO', targetId: 'p1', reason: 'SPAM' }))).code).toBe(
      'TARGET_NOT_FOUND',
    );
  });

  it('profilo di un admin o di un account non attivo, prova nascosta: 404', async () => {
    s.prisma.user.findUnique.mockResolvedValue({ id: 'admin-1', role: 'ADMIN', status: 'ATTIVO', profileHiddenAt: null });
    expect((await failure(s.reports.create(ME, { targetType: 'PROFILO', targetId: 'admin-1', reason: 'SPAM' }))).code).toBe(
      'TARGET_NOT_FOUND',
    );
    s.prisma.user.findUnique.mockResolvedValue({ id: OTHER, role: 'STUDENTE', status: 'IN_ATTESA', profileHiddenAt: null });
    expect((await failure(s.reports.create(ME, { targetType: 'PROFILO', targetId: OTHER, reason: 'SPAM' }))).code).toBe(
      'TARGET_NOT_FOUND',
    );
    s.prisma.skillProof.findUnique.mockResolvedValue({ id: 'pr1', hiddenAt: new Date(), userSkill: { userId: OTHER } });
    expect((await failure(s.reports.create(ME, { targetType: 'PROVA', targetId: 'pr1', reason: 'SPAM' }))).code).toBe(
      'TARGET_NOT_FOUND',
    );
  });

  it('messaggio di una chat di cui non faccio parte, o già eliminato: 404', async () => {
    s.prisma.message.findUnique.mockResolvedValue({
      id: 'm1',
      senderId: OTHER,
      deletedAt: null,
      hiddenAt: null,
      conversation: { participants: [{ userId: OTHER }, { userId: 'user-3' }] },
    });
    expect((await failure(s.reports.create(ME, { targetType: 'MESSAGGIO', targetId: 'm1', reason: 'SPAM' }))).code).toBe(
      'TARGET_NOT_FOUND',
    );
    s.prisma.message.findUnique.mockResolvedValue({
      id: 'm1',
      senderId: OTHER,
      deletedAt: new Date(),
      hiddenAt: null,
      conversation: { participants: [{ userId: ME.id }, { userId: OTHER }] },
    });
    expect((await failure(s.reports.create(ME, { targetType: 'MESSAGGIO', targetId: 'm1', reason: 'SPAM' }))).code).toBe(
      'TARGET_NOT_FOUND',
    );
  });
});
