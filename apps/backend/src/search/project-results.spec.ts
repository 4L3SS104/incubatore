import type { SkillLevel } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { toProjectThumb, toRoleResult, type ProjectThumbRow, type RoleResultRow, type RoleViewerContext } from './project-results.js';

const ME = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', role: 'STUDENTE' as const };
const OWNER = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
const PROJECT = '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e';
const ROLE = '6bc27da9-f384-4ae1-9d27-8fae4d507192';
const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
const TS = '4fa05b87-d162-4ecf-bb05-6d8c2b3e5f70';

const role = (status: 'APERTO' | 'CHIUSO', seats: number, taken: number) => ({ status, seats, _count: { members: taken } });

function project(overrides: Partial<ProjectThumbRow> = {}): ProjectThumbRow {
  return {
    id: PROJECT,
    title: 'App aule studio',
    imagePath: 'projects/abc.png',
    status: 'IDEA',
    hiddenAt: null,
    roles: [],
    ...overrides,
  };
}

function roleRow(overrides: Partial<RoleResultRow> = {}): RoleResultRow {
  return {
    id: ROLE,
    title: 'Programmatore Vue',
    description: null,
    seats: 2,
    status: 'APERTO',
    skills: [
      { skillId: TS, minLevel: 'BASE', skill: { name: 'TypeScript' } },
      { skillId: VUE, minLevel: 'INTERMEDIO', skill: { name: 'Vue' } },
    ],
    _count: { members: 1 },
    project: { id: PROJECT, title: 'App aule studio', imagePath: null, ownerId: OWNER },
    ...overrides,
  };
}

const skilled: ReadonlyMap<string, SkillLevel> = new Map([
  [VUE, 'AVANZATO'],
  [TS, 'BASE'],
]);

function ctx(overrides: Partial<RoleViewerContext> = {}): RoleViewerContext {
  return { viewer: ME, mySkills: skilled, myProjectIds: new Set(), myPendingRoleIds: new Set(), ...overrides };
}

describe('toProjectThumb (RF-14)', () => {
  it('miniatura: titolo, immagine, stato e numero di ruoli aperti con posti liberi', () => {
    const row = project({ roles: [role('APERTO', 2, 1), role('APERTO', 1, 1), role('CHIUSO', 2, 0), role('APERTO', 3, 0)] });
    expect(toProjectThumb(row)).toEqual({
      id: PROJECT,
      title: 'App aule studio',
      imageUrl: expect.stringContaining('/api/projects/2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e/image?v=abc&exp='),
      status: 'IDEA',
      hidden: false,
      openRoles: 2,
    });
  });

  it('progetto concluso: zero ruoli aperti; nascosto segnalato (lo vedono solo admin e proprietario)', () => {
    const row = project({ status: 'CONCLUSO', hiddenAt: new Date(), imagePath: null, roles: [role('APERTO', 2, 0)] });
    expect(toProjectThumb(row)).toMatchObject({ imageUrl: null, openRoles: 0, hidden: true });
  });
});

describe('toRoleResult (RF-14)', () => {
  it('ruolo con il suo progetto, competenze, posti liberi, "adatto a te"; ci si può candidare', () => {
    expect(toRoleResult(roleRow(), ctx())).toEqual({
      id: ROLE,
      title: 'Programmatore Vue',
      description: null,
      seats: 2,
      seatsTaken: 1,
      seatsFree: 1,
      status: 'APERTO',
      skills: [
        { skillId: TS, name: 'TypeScript', minLevel: 'BASE' },
        { skillId: VUE, name: 'Vue', minLevel: 'INTERMEDIO' },
      ],
      matchesMe: true,
      project: { id: PROJECT, title: 'App aule studio', imageUrl: null },
      canApply: true,
      applied: false,
    });
  });

  it('competenze sotto il minimo: non adatto, ma ci si può candidare lo stesso', () => {
    const result = toRoleResult(roleRow(), ctx({ mySkills: new Map([[VUE, 'BASE']]) }));
    expect(result).toMatchObject({ matchesMe: false, canApply: true });
  });

  it('candidatura già in attesa sul ruolo: "inviata", niente Candidati', () => {
    const result = toRoleResult(roleRow(), ctx({ myPendingRoleIds: new Set([ROLE]) }));
    expect(result).toMatchObject({ canApply: false, applied: true, matchesMe: true });
  });

  it('proprietario o membro del progetto: niente Candidati e niente "adatto a te"', () => {
    const asOwner = toRoleResult(roleRow({ project: { ...roleRow().project, ownerId: ME.id } }), ctx());
    expect(asOwner).toMatchObject({ canApply: false, matchesMe: false });
    const asMember = toRoleResult(roleRow(), ctx({ myProjectIds: new Set([PROJECT]) }));
    expect(asMember).toMatchObject({ canApply: false, matchesMe: false });
  });

  it("l'admin non partecipa ai progetti: niente Candidati e niente \"adatto a te\"", () => {
    const result = toRoleResult(roleRow(), ctx({ viewer: { id: OWNER.replace('1c', '9c'), role: 'ADMIN' } }));
    expect(result).toMatchObject({ canApply: false, matchesMe: false });
  });

  it('nessun posto libero: niente Candidati', () => {
    expect(toRoleResult(roleRow({ _count: { members: 2 } }), ctx())).toMatchObject({ seatsFree: 0, canApply: false });
  });
});
