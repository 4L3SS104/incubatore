import { api, ApiError } from './client';
import type { ProjectMember } from './projects';

// RF-12 · gestione del team. Le tre azioni chiedono sempre il motivo (anche il backend lo controlla).

/** Membro attivo (`leftAt` null) o ex membro, con il ruolo avuto. */
export interface TeamMember extends ProjectMember {
  leftAt: string | null;
}

export interface Team {
  active: TeamMember[];
  /** Ex membri, dal più recente a uscire. */
  past: TeamMember[];
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const getTeam = (projectId: string) => api<Team>(`/projects/${projectId}/members`);

export const removeMember = (projectId: string, userId: string, reason: string) =>
  api<void>(`/projects/${projectId}/members/${userId}`, json('DELETE', { reason }));

export const leaveProject = (projectId: string, reason: string) =>
  api<void>(`/projects/${projectId}/leave`, json('POST', { reason }));

export const transferOwnership = (projectId: string, userId: string, reason: string) =>
  api<void>(`/projects/${projectId}/transfer-ownership`, json('POST', { userId, reason }));

const KNOWN_ERRORS = new Set([
  'MEMBER_NOT_FOUND',
  'CANNOT_REMOVE_OWNER',
  'ALREADY_OWNER',
  'PROJECT_CONCLUDED',
  'PROJECT_NOT_FOUND',
  'FORBIDDEN',
  'REASON_REQUIRED',
  'REASON_TOO_LONG',
]);

/** Chiave del testo d'errore in `it.json` (`members.errors.*`): il codice del backend o "generico". */
export function memberErrorKey(err: unknown): string {
  if (err instanceof ApiError && KNOWN_ERRORS.has(err.code)) return `members.errors.${err.code}`;
  return 'members.errors.generic';
}
