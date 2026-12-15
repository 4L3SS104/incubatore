import type { Availability, Prisma, SkillLevel } from '@prisma/client';
import { effectiveAvailability } from '../profile/availability.js';
import { proofImageUrl } from '../profile/profile.service.js';
import { toUserChip, userChipSelect } from '../profile/user-chip.js';

export const MAX_CARD_SKILLS = 4;
export const MAX_CARD_THUMBNAILS = 3;

/** Campi letti per ogni persona trovata: UserChip, percorso, competenze con le prove. */
export const personSelect = {
  ...userChipSelect,
  studyPath: { select: { id: true, name: true } },
  skills: {
    select: {
      skillId: true,
      level: true,
      skill: { select: { name: true } },
      proofs: { select: { id: true, imagePath: true, hiddenAt: true }, orderBy: { createdAt: 'asc' } },
    },
  },
} satisfies Prisma.UserSelect;

export type PersonRow = Prisma.UserGetPayload<{ select: typeof personSelect }>;
type SkillRow = PersonRow['skills'][number];

const AVAILABILITY_RANK: Record<Availability, number> = {
  DISPONIBILE: 0,
  POCO_DISPONIBILE: 1,
  NON_DISPONIBILE: 2,
  DA_AGGIORNARE: 3,
};

const LEVEL_RANK: Record<SkillLevel, number> = { BASE: 1, INTERMEDIO: 2, AVANZATO: 3 };

/** Dimostrata = almeno una prova non nascosta dalla moderazione (come nel profilo, RF-06). */
const isProven = (skill: SkillRow) => skill.proofs.some((p) => p.hiddenAt === null);

/** Quante delle competenze cercate la persona ha dimostrato. */
const provenSearched = (person: PersonRow, searched: Set<string>) =>
  person.skills.filter((s) => searched.has(s.skillId) && isProven(s)).length;

/**
 * Ordine dei risultati (RF-13): prima chi ha più competenze dimostrate tra quelle cercate,
 * poi la disponibilità effettiva, poi cognome e nome.
 */
export function comparePeople(searchedIds: string[], now: Date = new Date()) {
  const searched = new Set(searchedIds);
  return (a: PersonRow, b: PersonRow): number =>
    provenSearched(b, searched) - provenSearched(a, searched) ||
    AVAILABILITY_RANK[effectiveAvailability(a, now)] - AVAILABILITY_RANK[effectiveAvailability(b, now)] ||
    a.lastName.localeCompare(b.lastName, 'it') ||
    a.firstName.localeCompare(b.firstName, 'it');
}

/** Competenze nella card: prima le cercate, poi le dimostrate, poi per livello, poi per nome. */
function cardSkills(skills: SkillRow[], searched: Set<string>): SkillRow[] {
  const first = (yes: boolean) => (yes ? 0 : 1);
  return [...skills].sort(
    (a, b) =>
      first(searched.has(a.skillId)) - first(searched.has(b.skillId)) ||
      first(isProven(a)) - first(isProven(b)) ||
      LEVEL_RANK[b.level] - LEVEL_RANK[a.level] ||
      a.skill.name.localeCompare(b.skill.name, 'it'),
  );
}

/** Card della ricerca persone: niente email; fino a 4 competenze e 3 miniature delle prove non nascoste. */
export function toPersonResult(person: PersonRow, searchedIds: string[], now: Date = new Date()) {
  const sorted = cardSkills(person.skills, new Set(searchedIds));
  const proofThumbnails = sorted
    .flatMap((s) => s.proofs)
    .filter((p) => p.hiddenAt === null && p.imagePath !== null)
    .slice(0, MAX_CARD_THUMBNAILS)
    .map((p) => ({ id: p.id, imageUrl: proofImageUrl(p.id, p.imagePath) as string }));

  return {
    ...toUserChip(person),
    availability: effectiveAvailability(person, now),
    studyPath: person.studyPath,
    skills: sorted.slice(0, MAX_CARD_SKILLS).map((s) => ({
      skillId: s.skillId,
      name: s.skill.name,
      level: s.level,
      proven: isProven(s),
    })),
    proofThumbnails,
  };
}

export type PersonResult = ReturnType<typeof toPersonResult>;
