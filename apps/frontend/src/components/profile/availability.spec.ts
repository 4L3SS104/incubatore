import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n';
import { availabilityInput, describeAvailability, emptyAvailability, validateAvailability } from './availability';

const t = i18n.global.t as unknown as (key: string, params?: Record<string, unknown>) => string;
const now = new Date('2026-12-14T12:00:00');

describe('form Disponibilità (RF-07)', () => {
  it('lo stato è obbligatorio; ore 1–40', () => {
    expect(validateAvailability(emptyAvailability(), now).availability).toBe('availabilityForm.errors.required');
    const d = { ...emptyAvailability(), availability: 'DISPONIBILE' as const, hoursPerWeek: 41 };
    expect(validateAvailability(d, now).hours).toBe('profile.errors.HOURS_INVALID');
  });

  it('"fino al" con data: serve una data futura', () => {
    const d = { ...emptyAvailability(), availability: 'DISPONIBILE' as const, untilMode: 'date' as const };
    expect(validateAvailability(d, now).until).toBe('availabilityForm.errors.dateRequired');
    expect(validateAvailability({ ...d, untilDate: new Date('2026-12-10') }, now).until).toBe('profile.errors.UNTIL_IN_PAST');
    // Oggi vale fino a fine giornata.
    expect(validateAvailability({ ...d, untilDate: new Date('2026-12-14') }, now)).toEqual({});
  });

  it('1 settimana e 1 mese da adesso; data scelta fino a fine giornata', () => {
    const base = { ...emptyAvailability(), availability: 'POCO_DISPONIBILE' as const };
    expect(availabilityInput({ ...base, untilMode: 'week' }, now).until).toBe(new Date('2026-12-21T12:00:00').toISOString());
    expect(availabilityInput({ ...base, untilMode: 'month' }, now).until).toBe(new Date('2027-01-14T12:00:00').toISOString());
    expect(availabilityInput({ ...base, untilMode: 'date', untilDate: new Date('2026-12-20') }, now).until).toBe(
      new Date('2026-12-20T23:59:59').toISOString(),
    );
    expect(availabilityInput({ ...base, untilMode: 'none' }, now).until).toBeNull();
  });

  it('descrizione per esteso', () => {
    const text = describeAvailability(
      {
        availability: 'DISPONIBILE',
        availableUntil: '2026-12-20T22:59:59Z',
        hoursPerWeek: 6,
        availabilityPurposes: ['SCOLASTICI', 'STARTUP'],
        contributionTypes: ['SVILUPPO', 'DESIGN'],
      },
      t,
    );
    expect(text).toMatch(/^Disponibile fino al 20\/12 · 6 h a settimana · per progetti scolastici e startup · contributo: sviluppo e design$/);
    expect(describeAvailability({ availability: 'DA_AGGIORNARE', availableUntil: null, hoursPerWeek: 3, availabilityPurposes: [], contributionTypes: [] }, t)).toBe(
      'Disponibilità da aggiornare',
    );
  });
});
