import type { ProjectMember } from '@/api/projects';

/** Dettaglio progetto come nei frame Figma 05 (mobile) e D2 (desktop). */

/** Barra dei posti: percentuale occupata, tra 0 e 100; 0 se il ruolo non ha posti. */
export function seatsPercent(taken: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((taken / total) * 100)));
}

/** Card "Team" della colonna: prima il proprietario, poi dal più vecchio; al massimo `limit`, più il numero degli altri. */
export function teamPreview(members: ProjectMember[], limit = 4): { shown: ProjectMember[]; more: number } {
  const sorted = [...members].sort(
    (a, b) => Number(b.isOwner) - Number(a.isOwner) || a.joinedAt.localeCompare(b.joinedAt),
  );
  return { shown: sorted.slice(0, limit), more: Math.max(0, sorted.length - limit) };
}
