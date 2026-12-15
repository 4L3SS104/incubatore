import { describe, expect, it } from 'vitest';
import { relativeTime } from './relative-time';

describe('relativeTime', () => {
  const now = new Date('2026-12-14T12:00:00Z');

  it('ore, giorni e settimane fa', () => {
    expect(relativeTime('2026-12-14T10:00:00Z', now)).toBe('2 ore fa');
    expect(relativeTime('2026-12-11T12:00:00Z', now)).toBe('3 giorni fa');
    expect(relativeTime('2026-12-13T12:00:00Z', now)).toBe('ieri');
    expect(relativeTime('2026-11-30T12:00:00Z', now)).toBe('2 settimane fa');
  });

  it('pochi secondi fa: "ora"', () => {
    expect(relativeTime('2026-12-14T11:59:50Z', now)).toBe('ora');
  });
});
