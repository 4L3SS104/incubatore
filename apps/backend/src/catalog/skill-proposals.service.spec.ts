import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditLogService } from '../audit/audit-log.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { SkillProposalsService } from './skill-proposals.service.js';

const ADMIN = 'admin-1';
const USER = 'user-1';
const AREA = { id: 'area-1', name: 'Frontend' };

function setup() {
  const prisma = {
    skillArea: { findFirst: vi.fn().mockResolvedValue({ id: AREA.id }) },
    skill: {
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  const audit = { record: vi.fn() };
  const notifications = { notify: vi.fn() };
  const service = new SkillProposalsService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditLogService,
    notifications as unknown as NotificationsService,
  );
  return { prisma, audit, notifications, service };
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  return ((err as HttpException).getResponse() as { code: string }).code;
}

const proposal = (over: object = {}) => ({
  id: 'skill-9',
  name: 'Svelte',
  status: 'PROPOSTA',
  active: true,
  area: AREA,
  proposedBy: { id: USER, firstName: 'Giulia', lastName: 'Rossi' },
  createdAt: new Date(),
  reviewedAt: null,
  ...over,
});

describe('SkillProposalsService · proposta', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it("crea la proposta in stato PROPOSTA, con chi l'ha fatta", async () => {
    t.prisma.skill.create.mockResolvedValue(proposal());

    await t.service.propose(USER, { name: 'Svelte', areaId: AREA.id });

    expect(t.prisma.skill.create.mock.calls[0][0].data).toEqual({
      name: 'Svelte',
      areaId: AREA.id,
      status: 'PROPOSTA',
      proposedById: USER,
    });
    expect(t.prisma.skill.findFirst.mock.calls[0][0].where).toEqual({ name: { equals: 'Svelte', mode: 'insensitive' } });
  });

  it('doppione già nel catalogo (anche con maiuscole diverse): 409 SKILL_ALREADY_EXISTS', async () => {
    t.prisma.skill.findFirst.mockResolvedValue({ id: 's1', status: 'APPROVATA' });
    expect(await errorCode(t.service.propose(USER, { name: 'vue', areaId: AREA.id }))).toBe('SKILL_ALREADY_EXISTS');
    expect(t.prisma.skill.create).not.toHaveBeenCalled();
  });

  it('doppione già proposto da qualcuno: 409 SKILL_ALREADY_PROPOSED', async () => {
    t.prisma.skill.findFirst.mockResolvedValue({ id: 's1', status: 'PROPOSTA' });
    expect(await errorCode(t.service.propose(USER, { name: 'Svelte', areaId: AREA.id }))).toBe('SKILL_ALREADY_PROPOSED');
  });

  it('una competenza rifiutata prima si può riproporre: torna in attesa', async () => {
    t.prisma.skill.findFirst.mockResolvedValue({ id: 's1', status: 'RIFIUTATA' });
    t.prisma.skill.update.mockResolvedValue(proposal({ id: 's1' }));

    await t.service.propose(USER, { name: 'Svelte', areaId: AREA.id });

    expect(t.prisma.skill.update.mock.calls[0][0]).toMatchObject({
      where: { id: 's1' },
      data: { status: 'PROPOSTA', proposedById: USER, reviewedAt: null },
    });
    expect(t.prisma.skill.create).not.toHaveBeenCalled();
  });

  it('area inesistente o disattivata: 400', async () => {
    t.prisma.skillArea.findFirst.mockResolvedValue(null);
    expect(await errorCode(t.service.propose(USER, { name: 'Svelte', areaId: 'x' }))).toBe('SKILL_AREA_NOT_AVAILABLE');
  });
});

describe('SkillProposalsService · decisione admin', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('elenco e contatore delle proposte in attesa', async () => {
    t.prisma.skill.count.mockResolvedValue(3);
    await expect(t.service.countPending()).resolves.toEqual({ count: 3 });
    await t.service.listPending();
    expect(t.prisma.skill.findMany.mock.calls[0][0]).toMatchObject({
      where: { status: 'PROPOSTA' },
      orderBy: { createdAt: 'asc' },
    });
  });

  it("approva cambiando nome e area: log admin e notifica a chi l'ha proposta", async () => {
    const design = { id: 'area-2', name: 'Design' };
    t.prisma.skill.findUnique.mockResolvedValue(proposal({ name: 'svelte js' }));
    t.prisma.skill.update.mockResolvedValue(proposal({ name: 'Svelte', status: 'APPROVATA', area: design }));

    const res = await t.service.approve(ADMIN, 'skill-9', { name: 'Svelte', areaId: design.id });

    expect(res.status).toBe('APPROVATA');
    expect(t.prisma.skill.update.mock.calls[0][0].data).toMatchObject({
      name: 'Svelte',
      areaId: design.id,
      status: 'APPROVATA',
      active: true,
    });
    expect(t.audit.record.mock.calls[0][0]).toEqual({
      adminId: ADMIN,
      action: 'COMPETENZA_APPROVATA',
      targetType: 'skill',
      targetId: 'skill-9',
      details: { proposedName: 'svelte js', name: 'Svelte', proposedAreaId: AREA.id, areaId: design.id },
    });
    expect(t.notifications.notify.mock.calls[0][0]).toEqual({
      recipientId: USER,
      type: 'COMPETENZA_APPROVATA',
      payload: { skillId: 'skill-9', skillName: 'Svelte', proposedName: 'svelte js', areaName: 'Design' },
    });
  });

  it('approvare con il nome di una competenza esistente: 409', async () => {
    t.prisma.skill.findUnique.mockResolvedValue(proposal());
    t.prisma.skill.findFirst.mockResolvedValue({ id: 'vue' });
    expect(await errorCode(t.service.approve(ADMIN, 'skill-9', { name: 'Vue' }))).toBe('NAME_ALREADY_EXISTS');
    expect(t.notifications.notify).not.toHaveBeenCalled();
  });

  it('una competenza già approvata non si approva di nuovo', async () => {
    t.prisma.skill.findUnique.mockResolvedValue(proposal({ status: 'APPROVATA' }));
    expect(await errorCode(t.service.approve(ADMIN, 'skill-9', {}))).toBe('SKILL_NOT_PENDING');
  });

  it('rifiuta con motivo: log admin e notifica con il motivo', async () => {
    t.prisma.skill.findUnique.mockResolvedValue(proposal());
    t.prisma.skill.update.mockResolvedValue(proposal({ status: 'RIFIUTATA' }));

    await t.service.reject(ADMIN, 'skill-9', 'Esiste già come "Vue"');

    expect(t.prisma.skill.update.mock.calls[0][0].data).toMatchObject({ status: 'RIFIUTATA' });
    expect(t.audit.record.mock.calls[0][0]).toMatchObject({
      action: 'COMPETENZA_RIFIUTATA',
      reason: 'Esiste già come "Vue"',
    });
    expect(t.notifications.notify.mock.calls[0][0]).toEqual({
      recipientId: USER,
      type: 'COMPETENZA_RIFIUTATA',
      payload: { skillId: 'skill-9', skillName: 'Svelte', reason: 'Esiste già come "Vue"' },
    });
  });

  it('si rifiuta solo una proposta in attesa', async () => {
    t.prisma.skill.findUnique.mockResolvedValue(proposal({ status: 'RIFIUTATA' }));
    expect(await errorCode(t.service.reject(ADMIN, 'skill-9'))).toBe('SKILL_NOT_PENDING');
    t.prisma.skill.findUnique.mockResolvedValue(null);
    expect(await errorCode(t.service.reject(ADMIN, 'x'))).toBe('SKILL_NOT_FOUND');
  });
});
