import type { LocationQuery } from 'vue-router';
import type { Availability, SkillLevel } from '@/api/projects';

/**
 * Stato di Esplora (U2b) ↔ query string. Tutti i filtri stanno nel link:
 * ricaricare la pagina dà gli stessi risultati, il link si condivide e il tasto indietro funziona (RF-13).
 * Le chiavi sono in italiano perché si vedono nella barra degli indirizzi.
 */

export const EXPLORE_TABS = ['progetti', 'ruoli', 'persone'] as const;
export type ExploreTab = (typeof EXPLORE_TABS)[number];

export const SKILL_LEVELS: SkillLevel[] = ['BASE', 'INTERMEDIO', 'AVANZATO'];
export const AVAILABILITIES: Availability[] = ['DISPONIBILE', 'POCO_DISPONIBILE', 'NON_DISPONIBILE', 'DA_AGGIORNARE'];

/** Stessi limiti del backend (`PeopleSearchQueryDto`). */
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

export interface ExploreState {
  tab: ExploreTab;
  /** Il testo resta quando si cambia scheda. */
  q: string;
  people: PeopleFilters;
}

export function defaultExploreState(): ExploreState {
  return {
    tab: 'progetti',
    q: '',
    people: { skillIds: [], minLevel: null, availability: null, studyPathId: null, onlyTeachers: false, page: 1 },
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

/** Legge lo stato dal link. Un valore sbagliato (link modificato a mano) si ignora invece di dare errore. */
export function readExploreQuery(query: LocationQuery): ExploreState {
  const state = defaultExploreState();
  const skillIds = values(query.competenze)
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter((v) => UUID.test(v));
  const page = Number(first(query.pagina));
  const studyPathId = first(query.percorso);

  return {
    tab: oneOf(EXPLORE_TABS, first(query.scheda)) ?? state.tab,
    q: (first(query.q) ?? '').trim().slice(0, MAX_QUERY_LENGTH),
    people: {
      skillIds: [...new Set(skillIds)].slice(0, MAX_SKILLS),
      minLevel: oneOf(SKILL_LEVELS, first(query.livello)),
      availability: oneOf(AVAILABILITIES, first(query.disponibilita)),
      studyPathId: studyPathId && UUID.test(studyPathId) ? studyPathId : null,
      onlyTeachers: ['1', 'true'].includes(first(query.docenti) ?? ''),
      page: Number.isInteger(page) && page >= 1 ? page : 1,
    },
  };
}

/**
 * Scrive lo stato nel link. I valori di default non si scrivono; i filtri Persone solo sulla scheda Persone.
 * Solo stringhe: va bene sia per `router.replace({ query })` sia per rileggerlo con `readExploreQuery`.
 */
export function toExploreQuery(state: ExploreState): Record<string, string> {
  const query: Record<string, string> = {};
  if (state.tab !== 'progetti') query.scheda = state.tab;
  if (state.q) query.q = state.q;
  if (state.tab !== 'persone') return query;

  const p = state.people;
  if (p.skillIds.length > 0) query.competenze = p.skillIds.join(',');
  if (p.minLevel) query.livello = p.minLevel;
  if (p.availability) query.disponibilita = p.availability;
  if (p.studyPathId) query.percorso = p.studyPathId;
  if (p.onlyTeachers) query.docenti = '1';
  if (p.page > 1) query.pagina = String(p.page);
  return query;
}
