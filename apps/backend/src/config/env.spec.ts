import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

describe('TRUST_PROXY_HOPS', () => {
  it('assente o vuota: 1 (solo nginx)', () => {
    expect(loadConfig({}).trustProxyHops).toBe(1);
    expect(loadConfig({ TRUST_PROXY_HOPS: '' }).trustProxyHops).toBe(1);
  });

  it('legge il numero di proxy', () => {
    expect(loadConfig({ TRUST_PROXY_HOPS: '0' }).trustProxyHops).toBe(0);
    expect(loadConfig({ TRUST_PROXY_HOPS: '2' }).trustProxyHops).toBe(2);
  });

  it('un valore non valido ferma l\'avvio', () => {
    for (const value of ['due', '-1', '1.5', 'true']) {
      expect(() => loadConfig({ TRUST_PROXY_HOPS: value })).toThrow('TRUST_PROXY_HOPS');
    }
  });
});
