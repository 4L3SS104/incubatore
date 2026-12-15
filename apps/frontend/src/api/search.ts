import type { PeopleFilters } from '@/pages/explore/explore-query';
import { api } from './client';
import type { Ref } from './profile';
import type { SkillLevel, UserChipData } from './projects';

/** Competenza mostrata nella card: al massimo 4, prima le cercate, poi le dimostrate. */
export interface PersonSkill {
  skillId: string;
  name: string;
  level: SkillLevel;
  /** Badge "dimostrata": almeno una prova visibile. */
  proven: boolean;
}

/** Card di Esplora › Persone (RF-13): niente email. */
export interface PersonResult extends UserChipData {
  studyPath: Ref | null;
  skills: PersonSkill[];
  /** Al massimo 3 miniature delle prove. */
  proofThumbnails: { id: string; imageUrl: string }[];
}

export interface PeoplePage {
  items: PersonResult[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Query string per `GET /search/people`, con i nomi dei parametri del backend.
 * I valori vuoti o di default non si mandano; le competenze si ripetono (`skillIds=a&skillIds=b`).
 */
export function peopleSearchQuery(q: string, filters: PeopleFilters): string {
  const search = new URLSearchParams();
  if (q.trim()) search.set('q', q.trim());
  for (const id of filters.skillIds) search.append('skillIds', id);
  if (filters.minLevel) search.set('minLevel', filters.minLevel);
  if (filters.availability) search.set('availability', filters.availability);
  if (filters.studyPathId) search.set('studyPathId', filters.studyPathId);
  if (filters.onlyTeachers) search.set('onlyTeachers', 'true');
  if (filters.page > 1) search.set('page', String(filters.page));
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const searchPeople = (q: string, filters: PeopleFilters) =>
  api<PeoplePage>(`/search/people${peopleSearchQuery(q, filters)}`);
