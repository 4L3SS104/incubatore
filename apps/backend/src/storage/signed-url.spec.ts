import { describe, expect, it } from 'vitest';
import { isValidImageUrl, signedImageUrl } from './signed-url.js';

const PATH = '/api/users/u1/avatar';
const NOW = Date.parse('2026-12-18T10:00:00Z');
const HOUR = 3600_000;

const parse = (url: string) => {
  const { pathname, searchParams } = new URL(url, 'http://nido.test');
  return { path: pathname, query: Object.fromEntries(searchParams) };
};

describe('URL firmati delle immagini', () => {
  const url = signedImageUrl(PATH, 'avatars/abc.png', NOW);
  const { path, query } = parse(url);

  it('è valido, e uguale per tutta la giornata (cache del browser)', () => {
    expect(path).toBe(PATH);
    expect(query.v).toBe('abc');
    expect(isValidImageUrl(path, query, NOW)).toBe(true);
    expect(signedImageUrl(PATH, 'avatars/abc.png', NOW + 13 * HOUR)).toBe(url);
  });

  it('scade: almeno 24 ore, al massimo 48', () => {
    expect(isValidImageUrl(path, query, NOW + 24 * HOUR)).toBe(true);
    expect(isValidImageUrl(path, query, NOW + 48 * HOUR)).toBe(false);
  });

  it('senza firma, o con una parte cambiata, non vale', () => {
    expect(isValidImageUrl(PATH, {}, NOW)).toBe(false);
    expect(isValidImageUrl(PATH, { v: 'abc' }, NOW)).toBe(false);
    expect(isValidImageUrl('/api/users/u2/avatar', query, NOW)).toBe(false);
    expect(isValidImageUrl(path, { ...query, v: 'altro' }, NOW)).toBe(false);
    expect(isValidImageUrl(path, { ...query, exp: String(Number(query.exp) + 24 * HOUR) }, NOW)).toBe(false);
    expect(isValidImageUrl(path, { ...query, sig: 'x' }, NOW)).toBe(false);
    expect(isValidImageUrl(path, { ...query, sig: [query.sig, query.sig] }, NOW)).toBe(false);
  });
});
