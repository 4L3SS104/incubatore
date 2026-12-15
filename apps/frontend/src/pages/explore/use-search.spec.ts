import { describe, expect, it, vi } from 'vitest';
import type { PeoplePage, PersonResult, ProjectThumb } from '@/api/search';
import { defaultExploreState, type PeopleFilters, type ProjectFilters } from './explore-query';
import { changeFilters, useSearch } from './use-search';

const filters = (): PeopleFilters => defaultExploreState().people;

const person = (id: string): PersonResult => ({
  id,
  firstName: 'Giulia',
  lastName: 'Bianchi',
  role: 'STUDENTE',
  availability: 'DISPONIBILE',
  avatarUrl: null,
  studyPath: null,
  skills: [],
  proofThumbnails: [],
});

const pageOf = (ids: string[], total = ids.length): PeoplePage => ({ items: ids.map(person), total, page: 1, pageSize: 20 });

/** Promessa che si risolve quando lo decide il test: serve a simulare risposte lente. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useSearch (RF-13, RF-14)', () => {
  it('carica: "in caricamento" durante la richiesta, poi risultati e totale', async () => {
    const reply = deferred<PeoplePage>();
    const fetchPage = vi.fn().mockReturnValue(reply.promise);
    const search = useSearch<PersonResult, PeopleFilters>(fetchPage);

    const done = search.load('vue', filters());
    expect(search.loading.value).toBe(true);
    expect(fetchPage).toHaveBeenCalledWith('vue', filters());

    reply.resolve(pageOf(['a', 'b'], 25));
    await done;
    expect(search.loading.value).toBe(false);
    expect(search.items.value.map((p) => p.id)).toEqual(['a', 'b']);
    expect(search.total.value).toBe(25);
    expect(search.failed.value).toBe(false);
  });

  it('errore: messaggio al posto dei risultati vecchi; la ricerca dopo lo toglie', async () => {
    const fetchPage = vi.fn().mockResolvedValueOnce(pageOf(['a'])).mockRejectedValueOnce(new Error('rete')).mockResolvedValueOnce(pageOf(['b']));
    const search = useSearch<PersonResult, PeopleFilters>(fetchPage);

    await search.load('', filters());
    await search.load('', filters());
    expect(search.failed.value).toBe(true);
    expect(search.items.value).toEqual([]);
    expect(search.total.value).toBe(0);
    expect(search.loading.value).toBe(false);

    await search.load('', filters());
    expect(search.failed.value).toBe(false);
    expect(search.items.value.map((p) => p.id)).toEqual(['b']);
  });

  it('risposta vecchia arrivata tardi: ignorata (vale l’ultima ricerca)', async () => {
    const slow = deferred<PeoplePage>();
    const fast = deferred<PeoplePage>();
    const fetchPage = vi.fn().mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise);
    const search = useSearch<PersonResult, PeopleFilters>(fetchPage);

    const first = search.load('v', filters());
    const second = search.load('vue', filters());
    fast.resolve(pageOf(['nuova']));
    await second;
    slow.resolve(pageOf(['vecchia']));
    await first;

    expect(search.items.value.map((p) => p.id)).toEqual(['nuova']);
    expect(search.loading.value).toBe(false);
  });

  it('anche un errore vecchio arrivato tardi è ignorato', async () => {
    const slow = deferred<PeoplePage>();
    const fetchPage = vi.fn().mockReturnValueOnce(slow.promise).mockResolvedValueOnce(pageOf(['ok']));
    const search = useSearch<PersonResult, PeopleFilters>(fetchPage);

    const first = search.load('v', filters());
    await search.load('vue', filters());
    slow.reject(new Error('rete'));
    await first;

    expect(search.failed.value).toBe(false);
    expect(search.items.value.map((p) => p.id)).toEqual(['ok']);
  });
});

describe('changeFilters (RF-13, RF-14)', () => {
  it('cambiare un filtro riporta a pagina 1', () => {
    const current = { ...filters(), page: 3 };
    expect(changeFilters(current, { minLevel: 'AVANZATO' })).toEqual({ ...filters(), minLevel: 'AVANZATO', page: 1 });
  });

  it('cambiare solo la pagina la tiene', () => {
    expect(changeFilters({ ...filters(), page: 3 }, { page: 4 }).page).toBe(4);
  });

  it('non modifica l’oggetto di partenza', () => {
    const current = { ...filters(), page: 3 };
    changeFilters(current, { onlyTeachers: true });
    expect(current).toEqual({ ...filters(), page: 3 });
  });
});

describe('useSearch e changeFilters con progetti e ruoli (RF-14)', () => {
  it('stessa logica per una scheda diversa: risultati di tipo diverso, filtri di tipo diverso', async () => {
    const thumbs = { items: [{ id: 'p1', title: 'App', imageUrl: null, status: 'APERTO' as const, hidden: false, openRoles: 2 }], total: 1, page: 1, pageSize: 20 };
    const fetchPage = vi.fn().mockResolvedValue(thumbs);
    const search = useSearch<ProjectThumb, ProjectFilters>(fetchPage);
    const projects = defaultExploreState().projects;
    await search.load('aule', projects);
    expect(fetchPage).toHaveBeenCalledWith('aule', projects);
    expect(search.items.value[0].openRoles).toBe(2);
  });

  it('cambiare un filtro dei ruoli riporta a pagina 1', () => {
    const roles = { ...defaultExploreState().roles, page: 4 };
    expect(changeFilters(roles, { fitsMe: true })).toEqual({ ...roles, fitsMe: true, page: 1 });
  });
});
