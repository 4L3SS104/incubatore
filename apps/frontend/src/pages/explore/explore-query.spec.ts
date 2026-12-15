import { describe, expect, it } from 'vitest';
import { defaultExploreState, readExploreQuery, toExploreQuery, type ExploreState } from './explore-query';

const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
const FIGMA = '4fa05b87-d162-4ecf-bb05-6d8c2b3e5f70';
const PATH = '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e';
const AREA = '5ab16c98-e273-4fd0-8c16-7e9d3c4f6081';

const defaults = defaultExploreState();

const fullState: ExploreState = {
  ...defaults,
  tab: 'persone',
  q: 'vue',
  people: {
    skillIds: [VUE, FIGMA],
    minLevel: 'AVANZATO',
    availability: 'DISPONIBILE',
    studyPathId: PATH,
    onlyTeachers: true,
    page: 2,
  },
};

const projectsState: ExploreState = {
  ...defaults,
  tab: 'progetti',
  q: 'aule',
  projects: { skillIds: [VUE], areaId: AREA, status: 'IN_LAVORAZIONE', onlyOpenRoles: true, page: 3 },
};

const rolesState: ExploreState = {
  ...defaults,
  tab: 'ruoli',
  q: 'vue',
  roles: { skillIds: [VUE, FIGMA], areaId: AREA, myLevel: 'INTERMEDIO', fitsMe: true, page: 2 },
};

describe('readExploreQuery (RF-13)', () => {
  it('URL vuoto: scheda Progetti e nessun filtro', () => {
    expect(readExploreQuery({})).toEqual(defaults);
    expect(defaults).toEqual({
      tab: 'progetti',
      q: '',
      people: { skillIds: [], minLevel: null, availability: null, studyPathId: null, onlyTeachers: false, page: 1 },
      projects: { skillIds: [], areaId: null, status: null, onlyOpenRoles: false, page: 1 },
      roles: { skillIds: [], areaId: null, myLevel: null, fitsMe: false, page: 1 },
    });
  });

  it('legge tutti i filtri della scheda Persone', () => {
    const query = {
      scheda: 'persone',
      q: 'vue',
      competenze: `${VUE},${FIGMA}`,
      livello: 'AVANZATO',
      disponibilita: 'DISPONIBILE',
      percorso: PATH,
      docenti: '1',
      pagina: '2',
    };
    expect(readExploreQuery(query)).toEqual(fullState);
  });

  it('competenze anche ripetute nel link; doppioni tolti', () => {
    const state = readExploreQuery({ scheda: 'persone', competenze: [VUE, `${FIGMA},${VUE}`] });
    expect(state.people.skillIds).toEqual([VUE, FIGMA]);
  });

  it('valori sbagliati (link modificato a mano): ignorati invece di dare errore', () => {
    const state = readExploreQuery({
      scheda: 'persone',
      competenze: `abc,${VUE}`,
      livello: 'ESPERTO',
      disponibilita: 'FORSE',
      percorso: 'xyz',
      docenti: 'forse',
      pagina: '-3',
    });
    expect(state).toEqual({ ...defaults, tab: 'persone', people: { ...defaults.people, skillIds: [VUE] } });
    expect(readExploreQuery({ scheda: 'gatti' }).tab).toBe('progetti');
    expect(readExploreQuery({ scheda: 'persone', pagina: '2.5' }).people.page).toBe(1);
  });

  it('testo ripulito e al massimo 100 caratteri; al massimo 10 competenze', () => {
    expect(readExploreQuery({ q: `  ${'a'.repeat(120)}  ` }).q).toHaveLength(100);
    const many = Array.from({ length: 12 }, (_, i) => `${i.toString(16).padStart(8, '0')}-c051-4dbe-a9f4-5c7b1a2d4e6f`);
    expect(readExploreQuery({ scheda: 'persone', competenze: many.join(',') }).people.skillIds).toHaveLength(10);
  });
});

describe('readExploreQuery (RF-14)', () => {
  it('legge i filtri della scheda Progetti (anche senza "scheda", che è quella di default)', () => {
    const query = { q: 'aule', competenze: VUE, area: AREA, stato: 'IN_LAVORAZIONE', aperti: '1', pagina: '3' };
    expect(readExploreQuery(query)).toEqual(projectsState);
  });

  it('legge i filtri della scheda Ruoli', () => {
    const query = { scheda: 'ruoli', q: 'vue', competenze: `${VUE},${FIGMA}`, area: AREA, livello: 'INTERMEDIO', adatti: '1', pagina: '2' };
    expect(readExploreQuery(query)).toEqual(rolesState);
  });

  it('legge solo i filtri della scheda aperta: "livello" in Persone non diventa il mio livello in Ruoli', () => {
    const state = readExploreQuery({ scheda: 'persone', livello: 'AVANZATO', stato: 'CONCLUSO', adatti: '1' });
    expect(state.people.minLevel).toBe('AVANZATO');
    expect(state.roles).toEqual(defaults.roles);
    expect(state.projects).toEqual(defaults.projects);
  });

  it('valori sbagliati ignorati', () => {
    expect(readExploreQuery({ stato: 'CHIUSO', area: 'xyz', aperti: 'forse' }).projects).toEqual(defaults.projects);
    expect(readExploreQuery({ scheda: 'ruoli', livello: 'ESPERTO', adatti: 'no' }).roles).toEqual(defaults.roles);
  });
});

describe('toExploreQuery (RF-13)', () => {
  it('scrive tutti i filtri della scheda Persone', () => {
    expect(toExploreQuery(fullState)).toEqual({
      scheda: 'persone',
      q: 'vue',
      competenze: `${VUE},${FIGMA}`,
      livello: 'AVANZATO',
      disponibilita: 'DISPONIBILE',
      percorso: PATH,
      docenti: '1',
      pagina: '2',
    });
  });

  it('i valori di default non finiscono nel link (link corto)', () => {
    expect(toExploreQuery(defaults)).toEqual({});
    expect(toExploreQuery({ ...defaults, tab: 'persone' })).toEqual({ scheda: 'persone' });
    expect(toExploreQuery({ ...defaults, tab: 'ruoli' })).toEqual({ scheda: 'ruoli' });
  });

  it('su un’altra scheda resta solo il testo (i filtri Persone non valgono lì)', () => {
    expect(toExploreQuery({ ...fullState, tab: 'ruoli' })).toEqual({ scheda: 'ruoli', q: 'vue' });
  });

  it('andata e ritorno: ricaricare la pagina dà lo stesso stato', () => {
    expect(readExploreQuery(toExploreQuery(fullState))).toEqual(fullState);
  });
});

describe('toExploreQuery (RF-14)', () => {
  it('scrive i filtri della scheda Progetti (senza "scheda": è quella di default)', () => {
    expect(toExploreQuery(projectsState)).toEqual({
      q: 'aule',
      competenze: VUE,
      area: AREA,
      stato: 'IN_LAVORAZIONE',
      aperti: '1',
      pagina: '3',
    });
  });

  it('scrive i filtri della scheda Ruoli', () => {
    expect(toExploreQuery(rolesState)).toEqual({
      scheda: 'ruoli',
      q: 'vue',
      competenze: `${VUE},${FIGMA}`,
      area: AREA,
      livello: 'INTERMEDIO',
      adatti: '1',
      pagina: '2',
    });
  });

  it('andata e ritorno per Progetti e Ruoli', () => {
    expect(readExploreQuery(toExploreQuery(projectsState))).toEqual(projectsState);
    expect(readExploreQuery(toExploreQuery(rolesState))).toEqual(rolesState);
  });
});
