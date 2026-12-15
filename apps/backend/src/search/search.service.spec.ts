import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { peopleWhere } from './people-filters.js';
import { personSelect, type PersonRow } from './people-results.js';
import { SearchService } from './search.service.js';

const NOW = new Date('2026-12-15T10:00:00Z');
const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
const STUDENT = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'io@studenti.itsincom.it', role: 'STUDENTE' as const };

function person(i: number, overrides: Partial<PersonRow> = {}): PersonRow {
  return {
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    firstName: `Nome${i}`,
    lastName: `Cognome${String(i).padStart(2, '0')}`,
    role: 'STUDENTE',
    availability: 'DISPONIBILE',
    availableUntil: null,
    avatarPath: null,
    profileHiddenAt: null,
    studyPath: null,
    skills: [],
    ...overrides,
  };
}

describe('SearchService.people (RF-13)', () => {
  const findMany = vi.fn();
  const service = new SearchService({ user: { findMany } } as unknown as PrismaService);

  beforeEach(() => findMany.mockReset());

  it('legge dal DB con il filtro di peopleWhere e i campi della card', async () => {
    findMany.mockResolvedValue([]);
    const query = { skillIds: [VUE], minLevel: 'INTERMEDIO' as const, q: 'giulia' };
    await service.people(query, STUDENT, NOW);
    expect(findMany).toHaveBeenCalledWith({ where: peopleWhere(query, STUDENT, NOW), select: personSelect });
  });

  it('ordina prima di tagliare la pagina: il migliore è in pagina 1 anche se il DB lo dà per ultimo', async () => {
    const best = person(99, {
      skills: [{ skillId: VUE, level: 'BASE', skill: { name: 'Vue' }, proofs: [{ id: 'p', imagePath: null, hiddenAt: null }] }],
    });
    findMany.mockResolvedValue([...Array.from({ length: 25 }, (_, i) => person(i)), best]);

    const page1 = await service.people({ skillIds: [VUE] }, STUDENT, NOW);
    expect(page1.items[0].id).toBe(best.id);
    expect(page1).toMatchObject({ total: 26, page: 1, pageSize: 20 });
    expect(page1.items).toHaveLength(20);

    const page2 = await service.people({ skillIds: [VUE], page: 2 }, STUDENT, NOW);
    expect(page2.items).toHaveLength(6);
    expect(page2.items[5].lastName).toBe('Cognome24');
  });

  it('pageSize scelto e pagina oltre la fine: lista vuota ma totale giusto', async () => {
    findMany.mockResolvedValue([person(1), person(2), person(3)]);
    const res = await service.people({ page: 3, pageSize: 2 }, STUDENT, NOW);
    expect(res).toEqual({ items: [], total: 3, page: 3, pageSize: 2 });
  });
});
