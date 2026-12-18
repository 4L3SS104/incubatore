import type { LocationQuery } from 'vue-router';
import type { Availability, ProjectStatus, SkillLevel } from '@/api/projects';

/**
 * Stato di Esplora (U2b) ↔ query string. Tutti i filtri stanno nel link:
 * ricaricare la pagina dà gli stessi risultati, il link si condivide e il tasto indietro funziona (RF-13, RF-14).
 * Le chiavi sono in italiano perché si vedono nella barra degli indirizzi.
 * Si leggono e si scrivono solo i filtri della scheda aperta: cambiando scheda resta solo il testo
 * (e "livello" non cambia significato: in Persone è il livello minimo, in Ruoli è il mio livello).
 */

export const EXPLORE_TABS = ['progetti', 'ruoli', 'persone'] as const;
export type ExploreTab = (typeof EXPLORE_TABS)[number];

export const SKILL_LEVELS: SkillLevel[] = ['BASE', 'INTERMEDIO', 'AVANZATO'];
export const AVAILABILITIES: Availability[] = ['DISPONIBILE', 'POCO_DISPONIBILE', 'NON_DISPONIBILE', 'DA_AGGIORNARE'];
export const PROJECT_STATUSES: ProjectStatus[] = ['IDEA', 'IN_CORSO', 'CONCLUSO', 'ABBANDONATO'];

/** Stessi limiti del backend (`SearchQueryDto`). */
export const MAX_QUERY_LENGTH = 100;
export const MAX_SKILLS = 10;

export interface PeopleFilters {
  skillIds: string[];
  minLevel: SkillLevel | null;
  availability: Availability | null;
  studyPathId: string | null;
  onlyTeachers: boolean;
  page: number;
}

export interface ProjectFilters {
  skillIds: string[];
  areaId: string | null;
  /** null = progetti non conclusi. */
  status: ProjectStatus | null;
  onlyOpenRoles: boolean;
  page: number;
}

export interface RoleFilters {
  skillIds: string[];
  areaId: string | null;
  /** Il livello che ho: ruoli che chiedono al massimo questo livello. */
  myLevel: SkillLevel | null;
  fitsMe: boolean;
  page: number;
}

export interface ExploreState {
  tab: ExploreTab;
  /** Il testo resta quando si cambia scheda. */
  q: string;
  people: PeopleFilters;
  projects: ProjectFilters;
  roles: RoleFilters;
}

export function defaultExploreState(): ExploreState {
  return {
    tab: 'progetti',
    q: '',
    people: { skillIds: [], minLevel: null, availability: null, studyPathId: null, onlyTeachers: false, page: 1 },
    projects: { skillIds: [], areaId: null, status: null, onlyOpenRoles: false, page: 1 },
    roles: { skillIds: [], areaId: null, myLevel: null, fitsMe: false, page: 1 },
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un valore della query: `?x=a` dà 'a', `?x=a&x=b` dà ['a', 'b']. */
const values = (value: LocationQuery[string] | undefined): string[] =>
  (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string');
const first = (value: LocationQuery[string] | undefined): string | null => values(value)[0] ?? null;

function oneOf<T extends string>(allowed: readonly T[], value: string | null): T | null {
  return allowed.includes(value as T) ? (value as T) : null;
}

const uuidOrNull = (value: string | null) => (value && UUID.test(value) ? value : null);
const flag = (value: string | null) => ['1', 'true'].includes(value ?? '');

function readSkills(query: LocationQuery): string[] {
  const ids = values(query.competenze)
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter((v) => UUID.test(v));
  return [...new Set(ids)].slice(0, MAX_SKILLS);
}

function readPage(query: LocationQuery): number {
  const page = Number(first(query.pagina));
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

/** Legge lo stato dal link. Un valore sbagliato (link modificato a mano) si ignora invece di dare errore. */
export function readExploreQuery(query: LocationQuery): ExploreState {
  const state = defaultExploreState();
  state.tab = oneOf(EXPLORE_TABS, first(query.scheda)) ?? state.tab;
  state.q = (first(query.q) ?? '').trim().slice(0, MAX_QUERY_LENGTH);

  const skillIds = readSkills(query);
  const page = readPage(query);
  if (state.tab === 'persone') {
    state.people = {
      skillIds,
      minLevel: oneOf(SKILL_LEVELS, first(query.livello)),
      availability: oneOf(AVAILABILITIES, first(query.disponibilita)),
      studyPathId: uuidOrNull(first(query.percorso)),
      onlyTeachers: flag(first(query.docenti)),
      page,
    };
  } else if (state.tab === 'progetti') {
    state.projects = {
      skillIds,
      areaId: uuidOrNull(first(query.area)),
      status: oneOf(PROJECT_STATUSES, first(query.stato)),
      onlyOpenRoles: flag(first(query.aperti)),
      page,
    };
  } else {
    state.roles = {
      skillIds,
      areaId: uuidOrNull(first(query.area)),
      myLevel: oneOf(SKILL_LEVELS, first(query.livello)),
      fitsMe: flag(first(query.adatti)),
      page,
    };
  }
  return state;
}

/**
 * Scrive lo stato nel link. I valori di default non si scrivono; solo i filtri della scheda aperta.
 * Solo stringhe: va bene sia per `router.replace({ query })` sia per rileggerlo con `readExploreQuery`.
 */
export function toExploreQuery(state: ExploreState): Record<string, string> {
  const query: Record<string, string> = {};
  const set = (key: string, value: string | null | false | undefined) => {
    if (value) query[key] = value;
  };
  set('scheda', state.tab !== 'progetti' && state.tab);
  set('q', state.q);

  const filters = state.tab === 'persone' ? state.people : state.tab === 'progetti' ? state.projects : state.roles;
  set('competenze', filters.skillIds.join(','));
  if (state.tab === 'persone') {
    set('livello', state.people.minLevel);
    set('disponibilita', state.people.availability);
    set('percorso', state.people.studyPathId);
    set('docenti', state.people.onlyTeachers && '1');
  } else if (state.tab === 'progetti') {
    set('area', state.projects.areaId);
    set('stato', state.projects.status);
    set('aperti', state.projects.onlyOpenRoles && '1');
  } else {
    set('area', state.roles.areaId);
    set('livello', state.roles.myLevel);
    set('adatti', state.roles.fitsMe && '1');
  }
  set('pagina', filters.page > 1 && String(filters.page));
  return query;
}
