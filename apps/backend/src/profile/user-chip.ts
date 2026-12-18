import type { Prisma } from '@prisma/client';
import { signedImageUrl } from '../storage/signed-url.js';
import { effectiveAvailability } from './availability.js';

/** Campi da leggere per costruire un `UserChipDto` (nome, ruolo, avatar, disponibilità). */
export const userChipSelect = {
  id: true,
  firstName: true,
  lastName: true,
  role: true,
  availability: true,
  availableUntil: true,
  avatarPath: true,
  profileHiddenAt: true,
} satisfies Prisma.UserSelect;

export type UserChipRow = Prisma.UserGetPayload<{ select: typeof userChipSelect }>;

/** URL firmato dell'avatar; `v` cambia a ogni nuova immagine. Profilo nascosto dalla moderazione: niente avatar. */
export function avatarUrl(user: { id: string; avatarPath: string | null; profileHiddenAt: Date | null }): string | null {
  if (!user.avatarPath || user.profileHiddenAt) return null;
  return signedImageUrl(`/api/users/${user.id}/avatar`, user.avatarPath);
}

/** Persona in breve, con la disponibilità effettiva (RF-07). */
export function toUserChip(user: UserChipRow) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    availability: effectiveAvailability(user),
    avatarUrl: avatarUrl(user),
  };
}
