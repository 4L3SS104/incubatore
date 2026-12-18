import { describe, expect, it } from 'vitest';
import { levelsAbove, projectsWhere, rolesWhere } from './project-filters.js';

const ME = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', role: 'STUDENTE' as const };
const ADMIN = { id: '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d', role: 'ADMIN' as const };
const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
const FIGMA = '4fa05b87-d162-4ecf-bb05-6d8c2b3e5f70';
const AREA = '5ab16c98-e273-4fd0-8c16-7e9d3c4f6081';

const visibleTo = (viewer: typeof ME) => ({ OR: [{ hiddenAt: null }, { ownerId: viewer.id }] });
const contains = (word: string) => ({ contains: word, mode: 'insensitive' });

describe('levelsAbove (RF-14)', () => {
  it('i livelli più alti di quello dato', () => {
    expect(levelsAbove('BASE')).toEqual(['INTERMEDIO', 'AVANZATO']);
    expect(levelsAbove('INTERMEDIO')).toEqual(['AVANZATO']);
    expect(levelsAbove('AVANZATO')).toEqual([]);
  });
});

describe('projectsWhere (RF-14)', () => {
  it('senza filtri: niente eliminati, nascosti solo per il proprietario, niente conclusi', () => {
    expect(projectsWhere({}, ME)).toEqual({ deletedAt: null, ...visibleTo(ME), status: { notIn: ['CONCLUSO', 'ABBANDONATO'] } });
  });

  it("l'admin vede anche i nascosti (mai gli eliminati)", () => {
    expect(projectsWhere({}, ADMIN)).toEqual({ deletedAt: null, status: { notIn: ['CONCLUSO', 'ABBANDONATO'] } });
  });

  it('stato scelto: anche i conclusi', () => {
    expect(projectsWhere({ status: 'CONCLUSO' }, ME).status).toBe('CONCLUSO');
  });

  it('competenze: un ruolo del progetto le richiede, tutte; area: almeno una competenza richiesta dell’area', () => {
    const where = projectsWhere({ skillIds: [VUE, FIGMA], areaId: AREA }, ME);
    expect(where.AND).toEqual([
      { roles: { some: { skills: { some: { skillId: VUE } } } } },
      { roles: { some: { skills: { some: { skillId: FIGMA } } } } },
      { roles: { some: { skills: { some: { skill: { areaId: AREA } } } } } },
    ]);
  });

  it('solo con ruoli aperti: un ruolo APERTO e progetto non concluso', () => {
    const where = projectsWhere({ onlyOpenRoles: true, status: 'CONCLUSO' }, ME);
    expect(where.AND).toEqual([{ status: { notIn: ['CONCLUSO', 'ABBANDONATO'] }, roles: { some: { status: 'APERTO' } } }]);
  });

  it('testo: ogni parola nel titolo, nella descrizione o in una competenza richiesta', () => {
    const where = projectsWhere({ q: ' aule  vue ' }, ME);
    const byWord = (word: string) => ({
      OR: [
        { title: contains(word) },
        { description: contains(word) },
        { roles: { some: { skills: { some: { skill: { name: contains(word) } } } } } },
      ],
    });
    expect(where.AND).toEqual([byWord('aule'), byWord('vue')]);
  });
});

describe('rolesWhere (RF-14)', () => {
  it('senza filtri: solo ruoli APERTI di progetti visibili, non eliminati e non conclusi', () => {
    expect(rolesWhere({}, ME)).toEqual({
      status: 'APERTO',
      project: { deletedAt: null, status: { notIn: ['CONCLUSO', 'ABBANDONATO'] }, ...visibleTo(ME) },
    });
    expect(rolesWhere({}, ADMIN).project).toEqual({ deletedAt: null, status: { notIn: ['CONCLUSO', 'ABBANDONATO'] } });
  });

  it('competenze (tutte) e area', () => {
    const where = rolesWhere({ skillIds: [VUE, FIGMA], areaId: AREA }, ME);
    expect(where.AND).toEqual([
      { skills: { some: { skillId: VUE } } },
      { skills: { some: { skillId: FIGMA } } },
      { skills: { some: { skill: { areaId: AREA } } } },
    ]);
  });

  it('il mio livello: nessuna competenza del ruolo chiede di più', () => {
    const where = rolesWhere({ myLevel: 'BASE' }, ME);
    expect(where.AND).toEqual([{ skills: { none: { minLevel: { in: ['INTERMEDIO', 'AVANZATO'] } } } }]);
  });

  it('il mio livello con competenze scelte: conta solo il livello chiesto per quelle', () => {
    const where = rolesWhere({ skillIds: [VUE], myLevel: 'INTERMEDIO' }, ME);
    expect(where.AND).toEqual([
      { skills: { some: { skillId: VUE } } },
      { skills: { none: { minLevel: { in: ['AVANZATO'] }, skillId: { in: [VUE] } } } },
    ]);
  });

  it('il mio livello AVANZATO: nessun limite', () => {
    expect(rolesWhere({ myLevel: 'AVANZATO' }, ME)).not.toHaveProperty('AND');
  });

  it('testo: titolo o descrizione del ruolo, titolo del progetto o competenza richiesta', () => {
    const where = rolesWhere({ q: 'vue' }, ME);
    expect(where.AND).toEqual([
      {
        OR: [
          { title: contains('vue') },
          { description: contains('vue') },
          { project: { title: contains('vue') } },
          { skills: { some: { skill: { name: contains('vue') } } } },
        ],
      },
    ]);
  });
});
