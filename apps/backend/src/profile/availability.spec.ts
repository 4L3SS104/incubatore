import { describe, expect, it } from 'vitest';
import { availableNowWhere, effectiveAvailability } from './availability.js';
import { toUserChip } from './user-chip.js';

const now = new Date('2026-12-14T12:00:00Z');

describe('RF-07 · disponibilità effettiva', () => {
  it('data "fino al" passata: DA_AGGIORNARE senza toccare il DB', () => {
    expect(effectiveAvailability({ availability: 'DISPONIBILE', availableUntil: new Date('2026-12-13T00:00:00Z') }, now)).toBe(
      'DA_AGGIORNARE',
    );
  });

  it('data futura o senza scadenza: lo stato scelto', () => {
    expect(effectiveAvailability({ availability: 'POCO_DISPONIBILE', availableUntil: new Date('2026-12-20T00:00:00Z') }, now)).toBe(
      'POCO_DISPONIBILE',
    );
    expect(effectiveAvailability({ availability: 'NON_DISPONIBILE', availableUntil: null }, now)).toBe('NON_DISPONIBILE');
  });

  it('filtro Prisma con la stessa regola (per la ricerca persone)', () => {
    expect(availableNowWhere('DISPONIBILE', now)).toEqual({
      availability: 'DISPONIBILE',
      OR: [{ availableUntil: null }, { availableUntil: { gte: now } }],
    });
    expect(availableNowWhere('DA_AGGIORNARE', now)).toEqual({
      OR: [{ availability: 'DA_AGGIORNARE' }, { availableUntil: { lt: now } }],
    });
  });

  it('UserChip: disponibilità effettiva e niente avatar se il profilo è nascosto', () => {
    const base = {
      id: 'u1',
      firstName: 'Giulia',
      lastName: 'Bianchi',
      role: 'STUDENTE' as const,
      availability: 'DISPONIBILE' as const,
      availableUntil: new Date('2000-01-01'),
      avatarPath: 'avatars/abc.png',
      profileHiddenAt: null,
    };
    expect(toUserChip(base)).toMatchObject({ availability: 'DA_AGGIORNARE', avatarUrl: expect.stringContaining('/api/users/u1/avatar?v=abc&exp=') });
    expect(toUserChip({ ...base, profileHiddenAt: new Date() }).avatarUrl).toBeNull();
  });
});
