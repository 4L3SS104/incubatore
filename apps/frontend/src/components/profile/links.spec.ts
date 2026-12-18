import { describe, expect, it } from 'vitest';
import { cleanLinks, linksError } from './links';

describe('link esterni del profilo (RF-06)', () => {
  it('toglie gli spazi e le righe vuote', () => {
    expect(cleanLinks([{ label: ' GitHub ', url: ' https://github.com/x ' }, { label: ' ', url: '' }])).toEqual([
      { label: 'GitHub', url: 'https://github.com/x' },
    ]);
  });

  it('servono nome e indirizzo http/https', () => {
    expect(linksError([])).toBeNull();
    expect(linksError([{ label: 'GitHub', url: 'https://github.com/x' }])).toBeNull();
    expect(linksError([{ label: '', url: 'https://github.com/x' }])).toBe('profile.errors.LINK_LABEL_REQUIRED');
    for (const url of ['', 'github.com/x', 'javascript:alert(1)', 'https://']) {
      expect(linksError([{ label: 'X', url }])).toBe('profile.errors.URL_INVALID');
    }
  });
});
