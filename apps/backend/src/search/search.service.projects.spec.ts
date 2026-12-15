import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { projectsWhere, rolesWhere } from './project-filters.js';
import { projectThumbSelect, roleResultSelect, type RoleResultRow } from './project-results.js';
import { SearchService } from './search.service.js';

const NOW = new Date('2026-12-15T10:00:00Z');
const ME = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'io@studenti.itsincom.it', role: 'STUDENTE' as const };
const ADMIN = { ...ME, role: 'ADMIN' as const };
const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
const PROJECT = '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e';
const OTHER_PROJECT = '7cd38eba-0495-4bf2-ae38-90bf5e618203';

function roleRow(i: number, overrides: Partial<RoleResultRow> = {}): RoleResultRow {
  return {
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    title: `Ruolo ${i}`,
    description: null,
    seats: 2,
    status: 'APERTO',
    skills: [{ skillId: VUE, minLevel: 'INTERMEDIO', skill: { name: 'Vue' } }],
    _count: { members: 0 },
    project: { id: PROJECT, title: 'App aule studio', imagePath: null, ownerId: '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d' },
    ...overrides,
  };
}

function makePrisma() {
  return {
    project: { findMany: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(0) },
    projectRole: { findMany: vi.fn().mockResolvedValue([]) },
    userSkill: { findMany: vi.fn().mockResolvedValue([]) },
    projectMember: { findMany: vi.fn().mockResolvedValue([]) },
    application: { findMany: vi.fn().mockResolvedValue([]) },
  };
}

describe('SearchService.projects (RF-14)', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: SearchService;

  beforeEach(() => {
    prisma = makePrisma();
    service = new SearchService(prisma as unknown as PrismaService);
  });

  it('pagina nel DB: filtro di projectsWhere, dai più recenti, skip/take e totale', async () => {
    prisma.project.findMany.mockResolvedValue([
      { id: PROJECT, title: 'App', imagePath: null, status: 'APERTO', hiddenAt: null, roles: [] },
    ]);
    prisma.project.count.mockResolvedValue(21);
    const query = { q: 'vue', onlyOpenRoles: true, page: 2 };

    const res = await service.projects(query, ME);

    const where = projectsWhere(query, ME);
    expect(prisma.project.findMany).toHaveBeenCalledWith({
      where,
      select: projectThumbSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 20,
      take: 20,
    });
    expect(prisma.project.count).toHaveBeenCalledWith({ where });
    expect(res).toEqual({
      items: [{ id: PROJECT, title: 'App', imageUrl: null, status: 'APERTO', hidden: false, openRoles: 0 }],
      total: 21,
      page: 2,
      pageSize: 20,
    });
  });
});

describe('SearchService.roles (RF-14)', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: SearchService;

  beforeEach(() => {
    prisma = makePrisma();
    service = new SearchService(prisma as unknown as PrismaService);
  });

  it('legge i ruoli con rolesWhere, dai più recenti, e i dati di chi guarda', async () => {
    const query = { skillIds: [VUE], myLevel: 'AVANZATO' as const };
    await service.roles(query, ME, NOW);
    expect(prisma.projectRole.findMany).toHaveBeenCalledWith({
      where: rolesWhere(query, ME),
      select: roleResultSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    expect(prisma.userSkill.findMany).toHaveBeenCalledWith({ where: { userId: ME.id }, select: { skillId: true, level: true } });
    expect(prisma.projectMember.findMany).toHaveBeenCalledWith({
      where: { userId: ME.id, leftAt: null },
      select: { projectId: true },
    });
    // Una candidatura in attesa ma già scaduta non blocca (come in RF-10).
    expect(prisma.application.findMany).toHaveBeenCalledWith({
      where: { applicantId: ME.id, status: 'IN_ATTESA', expiresAt: { gt: NOW } },
      select: { roleId: true },
    });
  });

  it('usa competenze, team e candidature di chi guarda per "adatto a te" e "Candidati"', async () => {
    const inMyTeam = roleRow(2, { project: { ...roleRow(2).project, id: OTHER_PROJECT } });
    prisma.projectRole.findMany.mockResolvedValue([roleRow(1), inMyTeam, roleRow(3)]);
    prisma.userSkill.findMany.mockResolvedValue([{ skillId: VUE, level: 'AVANZATO' }]);
    prisma.projectMember.findMany.mockResolvedValue([{ projectId: OTHER_PROJECT }]);
    prisma.application.findMany.mockResolvedValue([{ roleId: roleRow(3).id }]);

    const { items } = await service.roles({}, ME, NOW);
    expect(items.map((r) => [r.title, r.matchesMe, r.canApply, r.applied])).toEqual([
      ['Ruolo 1', true, true, false],
      ['Ruolo 2', false, false, false],
      ['Ruolo 3', true, false, true],
    ]);
  });

  it('"adatti a me": tiene solo i ruoli adatti, poi pagina; il totale conta solo quelli', async () => {
    const hard = { skills: [{ skillId: VUE, minLevel: 'AVANZATO' as const, skill: { name: 'Vue' } }] };
    prisma.projectRole.findMany.mockResolvedValue([
      ...Array.from({ length: 22 }, (_, i) => roleRow(i)),
      roleRow(90, hard),
      roleRow(91, hard),
    ]);
    prisma.userSkill.findMany.mockResolvedValue([{ skillId: VUE, level: 'INTERMEDIO' }]);

    const page2 = await service.roles({ fitsMe: true, page: 2 }, ME, NOW);
    expect(page2.total).toBe(22);
    expect(page2.items.map((r) => r.title)).toEqual(['Ruolo 20', 'Ruolo 21']);
    expect(page2.items.every((r) => r.matchesMe)).toBe(true);
  });

  it("admin: nessuna lettura di competenze, team o candidature (non partecipa ai progetti)", async () => {
    prisma.projectRole.findMany.mockResolvedValue([roleRow(1)]);
    const { items } = await service.roles({}, ADMIN, NOW);
    expect(prisma.userSkill.findMany).not.toHaveBeenCalled();
    expect(prisma.projectMember.findMany).not.toHaveBeenCalled();
    expect(prisma.application.findMany).not.toHaveBeenCalled();
    expect(items[0]).toMatchObject({ matchesMe: false, canApply: false });
  });
});
