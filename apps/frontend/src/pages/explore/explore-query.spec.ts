import { describe, expect, it } from 'vitest';
import { defaultExploreState, readExploreQuery, toExploreQuery, type ExploreState } from './explore-query';

const VUE = '3e9f4a76-c051-4dbe-a9f4-5c7b1a2d4e6f';
const FIGMA = '4fa05b87-d162-4ecf-bb05-6d8c2b3e5f70';
const PATH = '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e';

const fullState: ExploreState = {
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

describe('readExploreQuery (RF-13)', () => {
  it('URL vuoto: scheda Progetti e nessun filtro', () => {
    expect(readExploreQuery({})).toEqual(defaultExploreState());
    expect(defaultExploreState()).toEqual({
      tab: 'progetti',
      q: '',
      people: { skillIds: [], minLevel: null, availability: null, studyPathId: null, onlyTeachers: false, page: 1 },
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
    const state = readExploreQuery({ competenze: [VUE, `${FIGMA},${VUE}`] });
    expect(state.people.skillIds).toEqual([VUE, FIGMA]);
  });

  it('valori sbagliati (link modificato a mano): ignorati invece di dare errore', () => {
    const state = readExploreQuery({
      scheda: 'gatti',
      competenze: `abc,${VUE}`,
      livello: 'ESPERTO',
      disponibilita: 'FORSE',
      percorso: 'xyz',
      docenti: 'forse',
      pagina: '-3',
    });
    expect(state).toEqual({ ...defaultExploreState(), people: { ...defaultExploreState().people, skillIds: [VUE] } });
    expect(readExploreQuery({ pagina: '2.5' }).people.page).toBe(1);
  });

  it('testo ripulito e al massimo 100 caratteri; al massimo 10 competenze', () => {
    expect(readExploreQuery({ q: `  ${'a'.repeat(120)}  ` }).q).toHaveLength(100);
    const many = Array.from({ length: 12 }, (_, i) => `${i.toString(16).padStart(8, '0')}-c051-4dbe-a9f4-5c7b1a2d4e6f`);
    expect(readExploreQuery({ competenze: many.join(',') }).people.skillIds).toHaveLength(10);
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
    expect(toExploreQuery(defaultExploreState())).toEqual({});
    expect(toExploreQuery({ ...defaultExploreState(), tab: 'persone' })).toEqual({ scheda: 'persone' });
  });

  it('su un’altra scheda resta solo il testo (i filtri Persone non valgono lì)', () => {
    expect(toExploreQuery({ ...fullState, tab: 'ruoli' })).toEqual({ scheda: 'ruoli', q: 'vue' });
  });

  it('andata e ritorno: ricaricare la pagina dà lo stesso stato', () => {
    expect(readExploreQuery(toExploreQuery(fullState))).toEqual(fullState);
  });
});
