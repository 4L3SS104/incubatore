import { describe, expect, it } from 'vitest';

/**
 * Guardia del design system: i componenti usano solo le variabili del tema (`style.css`),
 * così la modalità notte e la scala dei testi valgono ovunque e nessuno le scavalca per sbaglio.
 */
const vueFiles = import.meta.glob<string>('./**/*.vue', { query: '?raw', import: 'default', eager: true });

/** Righe di tutti i file `.vue` che corrispondono a `pattern`, come `file:riga: testo`. */
function offending(pattern: RegExp): string[] {
  return Object.entries(vueFiles).flatMap(([file, source]) =>
    source
      .split('\n')
      .map((line, i) => ({ line: line.trim(), at: `${file}:${i + 1}` }))
      .filter(({ line }) => pattern.test(line))
      .map(({ line, at }) => `${at}: ${line}`),
  );
}

describe('design system', () => {
  it('trova i componenti', () => {
    expect(Object.keys(vueFiles).length).toBeGreaterThan(50);
  });

  it('nei componenti non ci sono colori scritti a mano (solo variabili del tema)', () => {
    expect(offending(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)).toEqual([]);
  });

  it('nei componenti le grandezze dei testi vengono dalla scala del tema', () => {
    expect(offending(/font-size:(?!\s*(var\(--nido-fs-[a-z0-9]+\)|inherit)\s*;)/)).toEqual([]);
  });

  it('le icone a un colore passano da MaskIcon (prendono il colore del testo, non quello scritto nel file SVG)', () => {
    expect(offending(/<img\b[^>]*:src="\w*(Icon|Green)"/)).toEqual([]);
  });

  it('nei componenti non si usano i colori fissi di PrimeVue (non cambiano con il tema)', () => {
    expect(offending(/var\(--p-(red|green|amber|surface)-\d+/)).toEqual([]);
  });
});
