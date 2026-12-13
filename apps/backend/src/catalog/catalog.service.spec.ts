import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { cleanName } from './catalog-name.js';
import { CatalogService } from './catalog.service.js';

function setup() {
  const prisma = {
    studyPath: { findMany: vi.fn().mockResolvedValue([]) },
    skillArea: { findMany: vi.fn().mockResolvedValue([]) },
    skill: { findMany: vi.fn().mockResolvedValue([]) },
  };
  return { prisma, service: new CatalogService(prisma as unknown as PrismaService) };
}

describe('CatalogService (lettura per gli utenti)', () => {
  it('percorsi e aree: solo quelli attivi, in ordine di nome', async () => {
    const { prisma, service } = setup();
    await service.listActiveStudyPaths();
    await service.listActiveSkillAreas();
    for (const call of [prisma.studyPath.findMany.mock.calls[0][0], prisma.skillArea.findMany.mock.calls[0][0]]) {
      expect(call.where).toEqual({ active: true });
      expect(call.orderBy).toEqual({ name: 'asc' });
    }
  });

  it('competenze: una disattivata, proposta, rifiutata o di area disattivata non compare', async () => {
    const { prisma, service } = setup();
    await service.listSelectableSkills();
    expect(prisma.skill.findMany.mock.calls[0][0].where).toEqual({
      status: 'APPROVATA',
      active: true,
      area: { active: true },
    });
  });

  it('competenze: filtro per area e per testo senza badare alle maiuscole', async () => {
    const { prisma, service } = setup();
    const areaId = '6f1c1d3a-1b2c-4d5e-8f90-1234567890ab';
    await service.listSelectableSkills({ areaId, q: 'vu' });
    expect(prisma.skill.findMany.mock.calls[0][0].where).toMatchObject({
      areaId,
      name: { contains: 'vu', mode: 'insensitive' },
    });
  });
});

describe('cleanName', () => {
  it('toglie gli spazi ai lati e unisce quelli interni', () => {
    expect(cleanName('  UX   research ')).toBe('UX research');
  });
});
