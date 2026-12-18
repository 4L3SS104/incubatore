import { describe, expect, it } from 'vitest';
import { comparePeople, toPersonResult, type PersonRow } from './people-results.js';

const NOW = new Date('2026-12-15T10:00:00Z');
const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
const FIGMA = '4fa05b87-d162-4ecf-bb05-6d8c2b3e5f70';
const SQL = '5ab16c98-e273-4fd0-8c16-7e9d3c4f6081';
const GIT = '6bc27da9-f384-4ae1-9d27-8fae4d507192';
const NEST = '7cd38eba-0495-4bf2-ae38-90bf5e618203';

type SkillRow = PersonRow['skills'][number];
type ProofRow = SkillRow['proofs'][number];

let proofSeq = 0;
function proof(overrides: Partial<ProofRow> = {}): ProofRow {
  proofSeq += 1;
  return { id: `proof-${proofSeq}`, imagePath: `proofs/${proofSeq}.png`, hiddenAt: null, ...overrides };
}

function skill(skillId: string, name: string, level: SkillRow['level'], proofs: ProofRow[] = []): SkillRow {
  return { skillId, level, skill: { name }, proofs };
}

function person(overrides: Partial<PersonRow> = {}): PersonRow {
  return {
    id: '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d',
    firstName: 'Giulia',
    lastName: 'Bianchi',
    role: 'STUDENTE',
    availability: 'DISPONIBILE',
    availableUntil: null,
    avatarPath: null,
    profileHiddenAt: null,
    studyPath: { id: '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e', name: 'Web Developer' },
    skills: [],
    ...overrides,
  };
}

describe('comparePeople (RF-13)', () => {
  const sortNames = (people: PersonRow[], searched: string[]) =>
    [...people].sort(comparePeople(searched, NOW)).map((p) => p.firstName);

  it('prima chi ha più competenze dimostrate tra quelle cercate', () => {
    const one = person({ firstName: 'Una', skills: [skill(VUE, 'Vue', 'AVANZATO', [proof()]), skill(FIGMA, 'Figma', 'AVANZATO')] });
    const two = person({
      firstName: 'Due',
      availability: 'POCO_DISPONIBILE',
      skills: [skill(VUE, 'Vue', 'BASE', [proof()]), skill(FIGMA, 'Figma', 'BASE', [proof()])],
    });
    expect(sortNames([one, two], [VUE, FIGMA])).toEqual(['Due', 'Una']);
  });

  it('una prova nascosta dalla moderazione non rende la competenza dimostrata', () => {
    const hidden = person({ firstName: 'Nascosta', skills: [skill(VUE, 'Vue', 'AVANZATO', [proof({ hiddenAt: NOW })])] });
    const visible = person({
      firstName: 'Visibile',
      availability: 'NON_DISPONIBILE',
      skills: [skill(VUE, 'Vue', 'BASE', [proof()])],
    });
    expect(sortNames([hidden, visible], [VUE])).toEqual(['Visibile', 'Nascosta']);
  });

  it('a parità: disponibilità effettiva (DISPONIBILE, POCO, NON, DA_AGGIORNARE)', () => {
    const people = [
      person({ firstName: 'Scaduta', availability: 'DISPONIBILE', availableUntil: new Date('2026-12-01T00:00:00Z') }),
      person({ firstName: 'Non', availability: 'NON_DISPONIBILE' }),
      person({ firstName: 'Si', availability: 'DISPONIBILE' }),
      person({ firstName: 'Poco', availability: 'POCO_DISPONIBILE' }),
    ];
    expect(sortNames(people, [])).toEqual(['Si', 'Poco', 'Non', 'Scaduta']);
  });

  it('a parità di tutto: cognome, poi nome', () => {
    const people = [
      person({ firstName: 'Marco', lastName: 'Verdi' }),
      person({ firstName: 'Luca', lastName: 'Bianchi' }),
      person({ firstName: 'Anna', lastName: 'Bianchi' }),
    ];
    expect(sortNames(people, [])).toEqual(['Anna', 'Luca', 'Marco']);
  });
});

describe('toPersonResult (RF-13)', () => {
  it('card leggera: UserChip, percorso, competenze; niente email', () => {
    const result = toPersonResult(person({ skills: [skill(VUE, 'Vue', 'INTERMEDIO', [proof()])] }), [], NOW);
    expect(result).toMatchObject({
      id: '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d',
      firstName: 'Giulia',
      lastName: 'Bianchi',
      role: 'STUDENTE',
      availability: 'DISPONIBILE',
      avatarUrl: null,
      studyPath: { id: '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e', name: 'Web Developer' },
      skills: [{ skillId: VUE, name: 'Vue', level: 'INTERMEDIO', proven: true }],
    });
    expect(result).not.toHaveProperty('email');
  });

  it('al massimo 4 competenze: prima le cercate, poi le dimostrate, poi per livello', () => {
    const row = person({
      skills: [
        skill(GIT, 'Git', 'BASE'),
        skill(SQL, 'SQL', 'AVANZATO'),
        skill(NEST, 'NestJS', 'BASE', [proof()]),
        skill(FIGMA, 'Figma', 'INTERMEDIO'),
        skill(VUE, 'Vue', 'BASE'),
      ],
    });
    const names = toPersonResult(row, [VUE], NOW).skills.map((s) => s.name);
    expect(names).toEqual(['Vue', 'NestJS', 'SQL', 'Figma']);
  });

  it('al massimo 3 miniature, nell’ordine delle competenze: solo prove con immagine e non nascoste', () => {
    const row = person({
      skills: [
        skill(VUE, 'Vue', 'AVANZATO', [proof({ id: 'p1' }), proof({ id: 'nascosta', hiddenAt: NOW }), proof({ id: 'link', imagePath: null })]),
        skill(SQL, 'SQL', 'AVANZATO', [proof({ id: 'p2', imagePath: 'proofs/aaa.png' }), proof({ id: 'p3' }), proof({ id: 'p4' })]),
      ],
    });
    // Vue è cercata, quindi viene prima di SQL anche se in ordine alfabetico verrebbe dopo.
    const thumbs = toPersonResult(row, [VUE], NOW).proofThumbnails;
    expect(thumbs.map((t) => t.id)).toEqual(['p1', 'p2', 'p3']);
    expect(thumbs[1].imageUrl).toContain('/api/proofs/p2/image?v=aaa&exp=');
  });

  it('disponibilità effettiva anche nella card ("fino al" scaduto = DA_AGGIORNARE)', () => {
    const row = person({ availability: 'DISPONIBILE', availableUntil: new Date('2026-12-01T00:00:00Z') });
    expect(toPersonResult(row, [], NOW).availability).toBe('DA_AGGIORNARE');
  });
});
