import { describe, expect, it } from 'vitest';
import type { ProjectCard, ProjectRole } from '@/api/projects';
import type { PersonResult } from '@/api/search';
import { suggestedPeople, topSkills, wantedSkills } from './home-sidebar';

const ME = 'me-1';
const role = (id: string, skills: [string, string][]): ProjectRole => ({
  id,
  title: `Ruolo ${id}`,
  description: null,
  seats: 1,
  seatsTaken: 0,
  seatsFree: 1,
  status: 'APERTO',
  skills: skills.map(([skillId, name]) => ({ skillId, name, minLevel: null })),
  matchesMe: false,
});
const project = (id: string, ownerId: string, roles: ProjectRole[]): ProjectCard => ({
  id,
  title: id,
  description: '',
  imageUrl: null,
  status: 'APERTO',
  createdAt: '2026-12-15T09:00:00.000Z',
  owner: { id: ownerId, firstName: 'X', lastName: 'Y', role: 'STUDENTE', availability: 'DISPONIBILE', avatarUrl: null },
  hidden: false,
  openRoles: roles,
});
const person = (id: string): PersonResult => ({
  id,
  firstName: id,
  lastName: 'Z',
  role: 'STUDENTE',
  availability: 'DISPONIBILE',
  avatarUrl: null,
  studyPath: null,
  skills: [],
  proofThumbnails: [],
});

const feed = [
  project('p1', 'altro', [role('r1', [['vue', 'Vue'], ['ts', 'TypeScript']]), role('r2', [['figma', 'Figma']])]),
  project('p2', ME, [role('r3', [['vue', 'Vue']]), role('r4', [['docker', 'Docker'], ['vue', 'Vue']])]),
  project('p3', 'altro', [role('r5', [['figma', 'Figma']])]),
];

describe('colonna laterale della Home (U2)', () => {
  it('competenze più cercate: quante volte le chiedono i ruoli aperti, dalla più cercata (poi per nome)', () => {
    expect(topSkills(feed)).toEqual([
      { skillId: 'vue', name: 'Vue', count: 3 },
      { skillId: 'figma', name: 'Figma', count: 2 },
      { skillId: 'docker', name: 'Docker', count: 1 },
      { skillId: 'ts', name: 'TypeScript', count: 1 },
    ]);
    expect(topSkills(feed, 2).map((s) => s.name)).toEqual(['Vue', 'Figma']);
  });

  it('competenze che servono ai miei progetti: solo i miei, dalla più richiesta', () => {
    expect(wantedSkills(feed, ME)).toEqual(['vue', 'docker']);
    expect(wantedSkills(feed, 'nessuno')).toEqual([]);
  });

  it('persone suggerite: mai io, al massimo 3', () => {
    expect(suggestedPeople([person(ME), person('a'), person('b'), person('c'), person('d')], ME).map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });
});
