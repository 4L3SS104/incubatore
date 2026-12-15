import type { PeopleFilters, ProjectFilters, RoleFilters } from '@/pages/explore/explore-query';
import { api } from './client';
import type { Ref } from './profile';
import type { ProjectRole, ProjectStatus, SkillLevel, UserChipData } from './projects';

/** Una pagina di risultati, uguale per le tre schede di Esplora. */
export interface SearchPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ─── Persone (RF-13) ───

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

export type PeoplePage = SearchPage<PersonResult>;

// ─── Progetti e ruoli (RF-14) ───

/** Miniatura della griglia di Esplora › Progetti. */
export interface ProjectThumb {
  id: string;
  title: string;
  imageUrl: string | null;
  status: ProjectStatus;
  /** Nascosto dalla moderazione: lo vedono solo admin e proprietario. */
  hidden: boolean;
  /** Ruoli APERTI con posti liberi (0 se concluso). */
  openRoles: number;
}

/** Ruolo di Esplora › Ruoli aperti: come nel dettaglio progetto, più il progetto e se ci si può candidare. */
export interface RoleResult extends ProjectRole {
  project: { id: string; title: string; imageUrl: string | null };
  canApply: boolean;
  /** Ha già una candidatura in attesa sul ruolo. */
  applied: boolean;
}

export type ProjectsPage = SearchPage<ProjectThumb>;
export type RolesPage = SearchPage<RoleResult>;

/**
 * Query string con i nomi dei parametri del backend. I valori vuoti, falsi o di default non si mandano;
 * le competenze si ripetono (`skillIds=a&skillIds=b`); la pagina solo dalla seconda in poi.
 */
function searchQuery(q: string, skillIds: string[], page: number, params: Record<string, string | boolean | null>): string {
  const search = new URLSearchParams();
  if (q.trim()) search.set('q', q.trim());
  for (const id of skillIds) search.append('skillIds', id);
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, String(value));
  }
  if (page > 1) search.set('page', String(page));
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const peopleSearchQuery = (q: string, f: PeopleFilters) =>
  searchQuery(q, f.skillIds, f.page, {
    minLevel: f.minLevel,
    availability: f.availability,
    studyPathId: f.studyPathId,
    onlyTeachers: f.onlyTeachers,
  });

export const projectsSearchQuery = (q: string, f: ProjectFilters) =>
  searchQuery(q, f.skillIds, f.page, { areaId: f.areaId, status: f.status, onlyOpenRoles: f.onlyOpenRoles });

export const rolesSearchQuery = (q: string, f: RoleFilters) =>
  searchQuery(q, f.skillIds, f.page, { areaId: f.areaId, myLevel: f.myLevel, fitsMe: f.fitsMe });

export const searchPeople = (q: string, filters: PeopleFilters) =>
  api<PeoplePage>(`/search/people${peopleSearchQuery(q, filters)}`);

export const searchProjects = (q: string, filters: ProjectFilters) =>
  api<ProjectsPage>(`/search/projects${projectsSearchQuery(q, filters)}`);

export const searchRoles = (q: string, filters: RoleFilters) =>
  api<RolesPage>(`/search/roles${rolesSearchQuery(q, filters)}`);
