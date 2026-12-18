import type { Team, TeamMember } from '@/api/members';
import { isFinished, type ProjectPermissions, type ProjectStatus } from '@/api/projects';

/**
 * RF-12: quali azioni sul team mostrare a chi guarda. I permessi veri li controlla il backend;
 * qui si decide solo cosa far vedere, a partire dai permessi che il backend calcola nel dettaglio.
 * Su un progetto concluso o abbandonato (sola lettura) non si mostra nessuna azione.
 */
type ProjectView = { status: ProjectStatus; permissions: Pick<ProjectPermissions, 'canEdit' | 'canLeave'> };

const editable = (p: ProjectView) => !isFinished(p.status);

/** "Rimuovi": il proprietario (che può modificare) su un membro attivo che non è il proprietario. */
export function canRemove(p: ProjectView, member: TeamMember): boolean {
  return editable(p) && p.permissions.canEdit && member.leftAt === null && !member.isOwner;
}

/** "Esci dal progetto": un membro che non è il proprietario. */
export function canLeave(p: ProjectView): boolean {
  return editable(p) && p.permissions.canLeave;
}

/** "Passa proprietà": a chi si può passare (membri attivi diversi dal proprietario). Vuoto = bottone nascosto. */
export function transferCandidates(p: ProjectView, team: Team): TeamMember[] {
  if (!editable(p) || !p.permissions.canEdit) return [];
  return team.active.filter((m) => !m.isOwner);
}
