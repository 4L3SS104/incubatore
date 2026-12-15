import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './client';
import { peopleSearchQuery, projectsSearchQuery, rolesSearchQuery, searchPeople, searchProjects, searchRoles } from './search';
import { defaultExploreState, type PeopleFilters } from '@/pages/explore/explore-query';

vi.mock('./client', () => ({ api: vi.fn() }));

const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
const FIGMA = '4fa05b87-d162-4ecf-bb05-6d8c2b3e5f70';
const PATH = '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e';

const noFilters: PeopleFilters = {
  skillIds: [],
  minLevel: null,
  availability: null,
  studyPathId: null,
  onlyTeachers: false,
  page: 1,
};

describe('ricerca persone, client API (RF-13)', () => {
  beforeEach(() => vi.mocked(api).mockReset());

  it('senza filtri: nessun parametro (il backend usa pagina 1 da 20)', () => {
    expect(peopleSearchQuery('', noFilters)).toBe('');
  });

  it('tutti i filtri, con i nomi del backend; competenze ripetute', () => {
    const query = peopleSearchQuery('vue js', {
      skillIds: [VUE, FIGMA],
      minLevel: 'AVANZATO',
      availability: 'DISPONIBILE',
      studyPathId: PATH,
      onlyTeachers: true,
      page: 2,
    });
    expect(query).toBe(
      `?q=vue+js&skillIds=${VUE}&skillIds=${FIGMA}&minLevel=AVANZATO&availability=DISPONIBILE` +
        `&studyPathId=${PATH}&onlyTeachers=true&page=2`,
    );
  });

  it('"solo docenti" spento e testo di soli spazi: non si mandano', () => {
    expect(peopleSearchQuery('   ', { ...noFilters, onlyTeachers: false })).toBe('');
  });

  it('searchPeople chiama GET /search/people con la query', async () => {
    const page = { items: [], total: 0, page: 1, pageSize: 20 };
    vi.mocked(api).mockResolvedValue(page);
    await expect(searchPeople('vue', { ...noFilters, skillIds: [VUE] })).resolves.toEqual(page);
    expect(api).toHaveBeenCalledWith(`/search/people?q=vue&skillIds=${VUE}`);
  });
});

describe('ricerca progetti e ruoli, client API (RF-14)', () => {
  const AREA = '5ab16c98-e273-4fd0-8c16-7e9d3c4f6081';
  const { projects, roles } = defaultExploreState();

  beforeEach(() => vi.mocked(api).mockReset());

  it('progetti: senza filtri nessun parametro; con tutti i filtri i nomi del backend', () => {
    expect(projectsSearchQuery('', projects)).toBe('');
    const query = projectsSearchQuery('aule', {
      skillIds: [VUE, FIGMA],
      areaId: AREA,
      status: 'IN_LAVORAZIONE',
      onlyOpenRoles: true,
      page: 3,
    });
    expect(query).toBe(
      `?q=aule&skillIds=${VUE}&skillIds=${FIGMA}&areaId=${AREA}&status=IN_LAVORAZIONE&onlyOpenRoles=true&page=3`,
    );
  });

  it('ruoli: senza filtri nessun parametro; con tutti i filtri i nomi del backend', () => {
    expect(rolesSearchQuery('  ', roles)).toBe('');
    const query = rolesSearchQuery('vue', { skillIds: [VUE], areaId: AREA, myLevel: 'BASE', fitsMe: true, page: 2 });
    expect(query).toBe(`?q=vue&skillIds=${VUE}&areaId=${AREA}&myLevel=BASE&fitsMe=true&page=2`);
  });

  it('searchProjects e searchRoles chiamano le rotte giuste', async () => {
    vi.mocked(api).mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    await searchProjects('aule', projects);
    await searchRoles('', { ...roles, fitsMe: true });
    expect(api).toHaveBeenNthCalledWith(1, '/search/projects?q=aule');
    expect(api).toHaveBeenNthCalledWith(2, '/search/roles?fitsMe=true');
  });
});
