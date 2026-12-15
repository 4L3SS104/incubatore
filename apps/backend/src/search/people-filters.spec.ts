import { describe, expect, it } from 'vitest';
import { availableNowWhere } from '../profile/availability.js';
import { levelsAtLeast, peopleWhere } from './people-filters.js';

const STUDENT = { role: 'STUDENTE' as const };
const ADMIN = { role: 'ADMIN' as const };
const NOW = new Date('2026-12-15T10:00:00Z');
const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
const FIGMA = '4fa05b87-d162-4ecf-bb05-6d8c2b3e5f70';

describe('levelsAtLeast (RF-13)', () => {
  it('BASE=1 < INTERMEDIO=2 < AVANZATO=3: dà il livello e quelli sopra', () => {
    expect(levelsAtLeast('BASE')).toEqual(['BASE', 'INTERMEDIO', 'AVANZATO']);
    expect(levelsAtLeast('INTERMEDIO')).toEqual(['INTERMEDIO', 'AVANZATO']);
    expect(levelsAtLeast('AVANZATO')).toEqual(['AVANZATO']);
  });
});

describe('peopleWhere (RF-13)', () => {
  it('senza filtri: solo account ATTIVI, niente admin, niente profili nascosti', () => {
    const where = peopleWhere({}, STUDENT, NOW);
    expect(where.status).toBe('ATTIVO');
    expect(where.role).toEqual({ in: ['STUDENTE', 'DOCENTE'] });
    expect(where.profileHiddenAt).toBeNull();
  });

  it("l'admin vede anche i profili nascosti (ma mai gli account non attivi)", () => {
    const where = peopleWhere({}, ADMIN, NOW);
    expect(where).not.toHaveProperty('profileHiddenAt');
    expect(where.status).toBe('ATTIVO');
  });

  it('più competenze: le deve avere tutte, ognuna almeno al livello minimo', () => {
    const where = peopleWhere({ skillIds: [VUE, FIGMA], minLevel: 'INTERMEDIO' }, STUDENT, NOW);
    expect(where.AND).toEqual([
      { skills: { some: { skillId: VUE, level: { in: ['INTERMEDIO', 'AVANZATO'] } } } },
      { skills: { some: { skillId: FIGMA, level: { in: ['INTERMEDIO', 'AVANZATO'] } } } },
    ]);
  });

  it('competenza senza livello minimo: va bene qualsiasi livello', () => {
    const where = peopleWhere({ skillIds: [VUE] }, STUDENT, NOW);
    expect(where.AND).toEqual([{ skills: { some: { skillId: VUE, level: { in: ['BASE', 'INTERMEDIO', 'AVANZATO'] } } } }]);
  });

  it('solo docenti e percorso di studio', () => {
    const where = peopleWhere({ onlyTeachers: true, studyPathId: VUE }, STUDENT, NOW);
    expect(where.role).toBe('DOCENTE');
    expect(where.studyPathId).toBe(VUE);
  });

  it('disponibilità effettiva: stessa regola di RF-07 ("fino al" scaduto = DA_AGGIORNARE)', () => {
    const where = peopleWhere({ availability: 'DISPONIBILE' }, STUDENT, NOW);
    expect(where.AND).toEqual([availableNowWhere('DISPONIBILE', NOW)]);
  });

  it('testo: ogni parola nel nome, nel cognome o nel nome di una competenza (mai nell’email)', () => {
    const where = peopleWhere({ q: '  giulia vue ' }, STUDENT, NOW);
    const byWord = (word: string) => ({
      OR: [
        { firstName: { contains: word, mode: 'insensitive' } },
        { lastName: { contains: word, mode: 'insensitive' } },
        { skills: { some: { skill: { name: { contains: word, mode: 'insensitive' } } } } },
      ],
    });
    expect(where.AND).toEqual([byWord('giulia'), byWord('vue')]);
    expect(JSON.stringify(where)).not.toContain('email');
  });
});
