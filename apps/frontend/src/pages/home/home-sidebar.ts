import type { ProjectCard } from '@/api/projects';
import type { PersonResult } from '@/api/search';

/**
 * Colonna laterale della Home su desktop (frame Figma D1), calcolata dai progetti già caricati nel feed:
 * niente chiamate in più per le competenze, una sola ricerca persone (RF-13) per i suggerimenti.
 */

export interface SkillCount {
  skillId: string;
  name: string;
  count: number;
}

/** Quante volte i ruoli aperti chiedono ogni competenza, dalla più cercata (a parità, per nome). */
function countSkills(projects: ProjectCard[]): SkillCount[] {
  const counts = new Map<string, SkillCount>();
  for (const p of projects) {
    for (const role of p.openRoles) {
      for (const s of role.skills) {
        const entry = counts.get(s.skillId) ?? { skillId: s.skillId, name: s.name, count: 0 };
        entry.count += 1;
        counts.set(s.skillId, entry);
      }
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'it'));
}

/** "Competenze più cercate": dai ruoli aperti del feed. */
export function topSkills(projects: ProjectCard[], limit = 6): SkillCount[] {
  return countSkills(projects).slice(0, limit);
}

/** Competenze che servono ai miei progetti (ruoli aperti), dalla più richiesta. */
export function wantedSkills(projects: ProjectCard[], meId: string): string[] {
  return countSkills(projects.filter((p) => p.owner.id === meId)).map((s) => s.skillId);
}

/** "Persone che potrebbero servirti": mai io, al massimo 3. */
export function suggestedPeople(people: PersonResult[], meId: string, limit = 3): PersonResult[] {
  return people.filter((p) => p.id !== meId).slice(0, limit);
}
