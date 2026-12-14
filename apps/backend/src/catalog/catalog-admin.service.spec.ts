import { HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditLogService } from '../audit/audit-log.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CatalogAdminService } from './catalog-admin.service.js';

const ADMIN = 'admin-1';
const AREA = { id: 'area-1', name: 'Frontend' };

function tableMock() {
  return { findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn().mockResolvedValue(null), create: vi.fn(), update: vi.fn() };
}

function setup() {
  const prisma = {
    studyPath: tableMock(),
    skillArea: tableMock(),
    skill: tableMock(),
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  const audit = { record: vi.fn() };
  const service = new CatalogAdminService(prisma as unknown as PrismaService, audit as unknown as AuditLogService);
  return { prisma, audit, service };
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  return ((err as HttpException).getResponse() as { code: string }).code;
}

const skill = (over: object = {}) => ({
  id: 'skill-1',
  name: 'Vue',
  status: 'APPROVATA',
  active: true,
  area: AREA,
  proposedBy: null,
  createdAt: new Date(),
  reviewedAt: new Date(),
  ...over,
});

describe('CatalogAdminService · percorsi e aree', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it("l'admin vede anche le voci disattivate", async () => {
    await t.service.listEntries('study_path');
    expect(t.prisma.studyPath.findMany.mock.calls[0][0].where).toBeUndefined();
  });

  it('aggiunge un percorso e lo scrive nel log admin', async () => {
    const created = { id: 'sp-9', name: 'Data Analyst', active: true };
    t.prisma.studyPath.create.mockResolvedValue(created);

    await expect(t.service.createEntry(ADMIN, 'study_path', 'Data Analyst')).resolves.toEqual(created);

    expect(t.audit.record).toHaveBeenCalledWith(
      {
        adminId: ADMIN,
        action: 'CATALOGO_MODIFICATO',
        targetType: 'study_path',
        targetId: 'sp-9',
        details: { operation: 'create', after: created },
      },
      t.prisma,
    );
  });

  it('rifiuta un nome già usato, senza badare alle maiuscole', async () => {
    t.prisma.skillArea.findFirst.mockResolvedValue({ id: 'altra' });
    expect(await errorCode(t.service.createEntry(ADMIN, 'skill_area', 'frontend'))).toBe('NAME_ALREADY_EXISTS');
    expect(t.prisma.skillArea.findFirst.mock.calls[0][0].where.name).toEqual({ equals: 'frontend', mode: 'insensitive' });
    expect(t.prisma.skillArea.create).not.toHaveBeenCalled();
    expect(t.audit.record).not.toHaveBeenCalled();
  });

  it('un doppione arrivato nello stesso istante (vincolo unique) diventa 409', async () => {
    t.prisma.studyPath.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' }),
    );
    expect(await errorCode(t.service.createEntry(ADMIN, 'study_path', 'Web Developer'))).toBe('NAME_ALREADY_EXISTS');
  });

  it('disattiva un percorso (mai cancellare) e salva prima e dopo nel log', async () => {
    const before = { id: 'sp-1', name: 'Web Developer', active: true };
    const after = { ...before, active: false };
    t.prisma.studyPath.findUnique.mockResolvedValue(before);
    t.prisma.studyPath.update.mockResolvedValue(after);

    await t.service.updateEntry(ADMIN, 'study_path', 'sp-1', { active: false });

    expect(t.prisma.studyPath.update.mock.calls[0][0].data).toEqual({ active: false });
    expect(t.audit.record.mock.calls[0][0].details).toEqual({ operation: 'update', before, after });
  });

  it('se non cambia nulla non scrive e non registra', async () => {
    const before = { id: 'sp-1', name: 'Web Developer', active: true };
    t.prisma.studyPath.findUnique.mockResolvedValue(before);

    await expect(t.service.updateEntry(ADMIN, 'study_path', 'sp-1', { name: 'Web Developer', active: true })).resolves.toBe(
      before,
    );
    expect(t.prisma.studyPath.update).not.toHaveBeenCalled();
    expect(t.audit.record).not.toHaveBeenCalled();
  });

  it('rinominare con il nome di un altro: 409; la voce stessa non conta come doppione', async () => {
    t.prisma.skillArea.findUnique.mockResolvedValue({ id: 'a-1', name: 'Frontend', active: true });
    t.prisma.skillArea.findFirst.mockResolvedValue({ id: 'a-2' });

    expect(await errorCode(t.service.updateEntry(ADMIN, 'skill_area', 'a-1', { name: 'Backend' }))).toBe(
      'NAME_ALREADY_EXISTS',
    );
    expect(t.prisma.skillArea.findFirst.mock.calls[0][0].where.NOT).toEqual({ id: 'a-1' });
  });

  it('voce inesistente: 404 con il codice giusto', async () => {
    t.prisma.studyPath.findUnique.mockResolvedValue(null);
    t.prisma.skillArea.findUnique.mockResolvedValue(null);
    expect(await errorCode(t.service.updateEntry(ADMIN, 'study_path', 'x', { active: false }))).toBe(
      'STUDY_PATH_NOT_FOUND',
    );
    expect(await errorCode(t.service.updateEntry(ADMIN, 'skill_area', 'x', { active: false }))).toBe(
      'SKILL_AREA_NOT_FOUND',
    );
  });
});

describe('CatalogAdminService · competenze', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
    t.prisma.skillArea.findFirst.mockResolvedValue({ id: AREA.id });
  });

  it("l'admin filtra per area, stato, attiva e testo", async () => {
    await t.service.listSkills({ areaId: AREA.id, status: 'PROPOSTA', active: false, q: 'vu' });
    expect(t.prisma.skill.findMany.mock.calls[0][0].where).toEqual({
      areaId: AREA.id,
      status: 'PROPOSTA',
      active: false,
      name: { contains: 'vu', mode: 'insensitive' },
    });
  });

  it("la competenza aggiunta dall'admin è già approvata", async () => {
    t.prisma.skill.create.mockResolvedValue(skill({ name: 'Svelte' }));

    await t.service.createSkill(ADMIN, { name: 'Svelte', areaId: AREA.id });

    expect(t.prisma.skill.create.mock.calls[0][0].data).toMatchObject({
      name: 'Svelte',
      areaId: AREA.id,
      status: 'APPROVATA',
    });
    expect(t.audit.record.mock.calls[0][0]).toMatchObject({ action: 'CATALOGO_MODIFICATO', targetType: 'skill' });
  });

  it("non si aggiunge una competenza in un'area inesistente o disattivata", async () => {
    t.prisma.skillArea.findFirst.mockResolvedValue(null);
    expect(await errorCode(t.service.createSkill(ADMIN, { name: 'Svelte', areaId: 'spenta' }))).toBe(
      'SKILL_AREA_NOT_AVAILABLE',
    );
    expect(t.prisma.skillArea.findFirst.mock.calls[0][0].where).toEqual({ id: 'spenta', active: true });
  });

  it('sposta una competenza di area e la disattiva', async () => {
    t.prisma.skill.findUnique.mockResolvedValue(skill());
    t.prisma.skill.update.mockResolvedValue(skill({ active: false, area: { id: 'area-2', name: 'Design' } }));

    await t.service.updateSkill(ADMIN, 'skill-1', { areaId: 'area-2', active: false });

    expect(t.prisma.skill.update.mock.calls[0][0].data).toEqual({ areaId: 'area-2', active: false });
    expect(t.audit.record.mock.calls[0][0].details).toMatchObject({
      before: { areaId: AREA.id, active: true },
      after: { areaId: 'area-2', active: false },
    });
  });

  it('una proposta non si modifica da qui (si approva o si rifiuta)', async () => {
    t.prisma.skill.findUnique.mockResolvedValue(skill({ status: 'PROPOSTA' }));
    expect(await errorCode(t.service.updateSkill(ADMIN, 'skill-1', { name: 'Vue.js' }))).toBe('SKILL_NOT_APPROVED');
  });

  it('competenza inesistente: 404', async () => {
    t.prisma.skill.findUnique.mockResolvedValue(null);
    expect(await errorCode(t.service.updateSkill(ADMIN, 'x', { active: false }))).toBe('SKILL_NOT_FOUND');
  });
});
