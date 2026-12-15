import type { Availability } from '@prisma/client';

/**
 * RF-07: disponibilità "effettiva", calcolata in lettura.
 * Se la data "fino al" è passata lo stato torna DA_AGGIORNARE da solo, senza job:
 * il valore nel DB può restare vecchio, ma nessuna API lo espone così.
 * Chi filtra per disponibilità nel DB (ricerca persone, RF-13) deve usare `availableNowWhere`.
 */
export function effectiveAvailability(
  user: { availability: Availability; availableUntil: Date | null },
  now: Date = new Date(),
): Availability {
  if (user.availableUntil && user.availableUntil.getTime() < now.getTime()) return 'DA_AGGIORNARE';
  return user.availability;
}

/** Filtro Prisma per "stato effettivo = `availability`" (stessa regola di `effectiveAvailability`). */
export function availableNowWhere(availability: Availability, now: Date = new Date()) {
  if (availability === 'DA_AGGIORNARE') {
    return { OR: [{ availability }, { availableUntil: { lt: now } }] };
  }
  return { availability, OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] };
}
