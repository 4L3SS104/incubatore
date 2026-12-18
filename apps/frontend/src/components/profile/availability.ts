import type { AvailabilityInput, AvailabilityPurpose, ChoosableAvailability, ContributionType, Profile } from '@/api/profile';

type Translate = (key: string, params?: Record<string, unknown>) => string;

export type UntilMode = 'none' | 'week' | 'month' | 'date';

/** Stato del form Disponibilità (RF-07). */
export interface AvailabilityDraft {
  availability: ChoosableAvailability | null;
  untilMode: UntilMode;
  untilDate: Date | null;
  hoursPerWeek: number | null;
  purposes: AvailabilityPurpose[];
  contributions: ContributionType[];
}

export function emptyAvailability(): AvailabilityDraft {
  return { availability: null, untilMode: 'none', untilDate: null, hoursPerWeek: null, purposes: [], contributions: [] };
}

export function availabilityFromProfile(p: Pick<Profile, 'availability' | 'availableUntil' | 'hoursPerWeek' | 'availabilityPurposes' | 'contributionTypes'>): AvailabilityDraft {
  return {
    availability: p.availability === 'DA_AGGIORNARE' ? null : p.availability,
    untilMode: p.availableUntil ? 'date' : 'none',
    untilDate: p.availableUntil ? new Date(p.availableUntil) : null,
    hoursPerWeek: p.hoursPerWeek,
    purposes: [...p.availabilityPurposes],
    contributions: [...p.contributionTypes],
  };
}

/** Fine della giornata scelta (ora locale): "fino al 20/12" vale per tutto il 20. */
const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);

function untilDate(d: AvailabilityDraft, now: Date): Date | null {
  if (d.untilMode === 'week') return new Date(now.getTime() + 7 * 86400_000);
  if (d.untilMode === 'month') {
    const next = new Date(now);
    next.setMonth(next.getMonth() + 1);
    return next;
  }
  if (d.untilMode === 'date') return d.untilDate ? endOfDay(d.untilDate) : null;
  return null;
}

/** Errori: campo → chiave di it.json. */
export function validateAvailability(d: AvailabilityDraft, now: Date = new Date()): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!d.availability) errors.availability = 'availabilityForm.errors.required';
  if (d.untilMode === 'date') {
    const until = untilDate(d, now);
    if (!until) errors.until = 'availabilityForm.errors.dateRequired';
    else if (until.getTime() <= now.getTime()) errors.until = 'profile.errors.UNTIL_IN_PAST';
  }
  if (d.hoursPerWeek !== null && (!Number.isInteger(d.hoursPerWeek) || d.hoursPerWeek < 1 || d.hoursPerWeek > 40)) {
    errors.hours = 'profile.errors.HOURS_INVALID';
  }
  return errors;
}

export function availabilityInput(d: AvailabilityDraft, now: Date = new Date()): AvailabilityInput {
  return {
    availability: d.availability!,
    until: untilDate(d, now)?.toISOString() ?? null,
    hoursPerWeek: d.hoursPerWeek,
    purposes: d.purposes,
    contributions: d.contributions,
  };
}

const shortDate = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'numeric' });

/** "Disponibile fino al 20/12 · 6 h/sett. · per progetti scolastici e startup" (profilo, Home). */
export function describeAvailability(
  p: Pick<Profile, 'availability' | 'availableUntil' | 'hoursPerWeek' | 'availabilityPurposes' | 'contributionTypes'>,
  t: Translate,
): string {
  const parts = [t(`availability.${p.availability}`)];
  if (p.availability === 'DA_AGGIORNARE') return parts[0];
  if (p.availableUntil) parts[0] += ` ${t('availabilityForm.untilShort', { date: shortDate.format(new Date(p.availableUntil)) })}`;
  if (p.hoursPerWeek) parts.push(t('availabilityForm.hoursShort', { n: p.hoursPerWeek }));
  if (p.availabilityPurposes.length) {
    const list = p.availabilityPurposes.map((x) => t(`availabilityPurpose.${x}`));
    parts.push(t('availabilityForm.forShort', { list: new Intl.ListFormat('it-IT', { type: 'conjunction' }).format(list) }));
  }
  if (p.contributionTypes.length) {
    const list = p.contributionTypes.map((x) => t(`contributionType.${x}`));
    parts.push(t('availabilityForm.contributionShort', { list: new Intl.ListFormat('it-IT', { type: 'conjunction' }).format(list) }));
  }
  return parts.join(' · ');
}
