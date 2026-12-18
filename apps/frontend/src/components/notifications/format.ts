import type { RouteLocationRaw } from 'vue-router';
import type { AppNotification } from '@/api/notifications';

/**
 * Testo e link di ogni notifica (RF-15), in un solo posto. Il backend manda solo `type` + `payload`:
 * qui si sceglie la chiave di it.json (`notifications.types.*`) con i suoi parametri e la pagina da aprire.
 */
export interface NotificationText {
  key: string;
  params: Record<string, string>;
}

type Translate = (key: string) => string;

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

export function notificationText(n: Pick<AppNotification, 'type' | 'payload'>, t: Translate, meId?: string): NotificationText {
  const p = n.payload;
  const params: Record<string, string> = {
    project: str(p.projectTitle),
    role: str(p.roleTitle),
    actor: str(p.actorName),
    skill: str(p.skillName),
  };
  switch (n.type) {
    case 'CANDIDATURA_ANNULLATA':
    case 'INVITO_ANNULLATO': {
      const cause = str(p.cause);
      return { key: `notifications.types.${n.type}`, params: { ...params, cause: cause ? t(`notifications.causes.${cause}`) : '' } };
    }
    case 'PROPRIETA_PASSATA':
      return str(p.newOwnerId) && str(p.newOwnerId) === meId
        ? { key: 'notifications.types.PROPRIETA_PASSATA_ME', params }
        : { key: 'notifications.types.PROPRIETA_PASSATA', params: { ...params, owner: str(p.newOwnerName) } };
    case 'STATO_PROGETTO_CAMBIATO':
      return { key: 'notifications.types.STATO_PROGETTO_CAMBIATO', params: { ...params, status: t(`projectStatus.${str(p.toStatus)}`) } };
    case 'COMPETENZA_APPROVATA': {
      const proposed = str(p.proposedName);
      const renamed = proposed && proposed.toLowerCase() !== params.skill.toLowerCase();
      return {
        key: renamed ? 'notifications.types.COMPETENZA_APPROVATA_RENAMED' : 'notifications.types.COMPETENZA_APPROVATA',
        params: { ...params, proposed, area: str(p.areaName) },
      };
    }
    default:
      return { key: `notifications.types.${n.type}`, params };
  }
}

/** Motivazione o messaggio da mostrare sotto il testo (rimozione, eliminazione, rifiuto…), se c'è. */
export function notificationNote(n: Pick<AppNotification, 'payload'>): string | null {
  const note = str(n.payload.reason) || str(n.payload.message);
  return note || null;
}

/** Dove porta il click; null se non c'è più nulla da aprire (es. progetto eliminato). */
export function notificationLink(n: Pick<AppNotification, 'type' | 'payload'>): RouteLocationRaw | null {
  const projectId = str(n.payload.projectId);
  const project: RouteLocationRaw | null = projectId ? { name: 'project-detail', params: { id: projectId } } : null;
  switch (n.type) {
    case 'CANDIDATURA_RICEVUTA':
      return { name: 'inbox', query: { scheda: 'candidature' } };
    case 'INVITO_RICEVUTO':
      return { name: 'inbox', query: { scheda: 'inviti' } };
    case 'PROGETTO_ELIMINATO':
    case 'ACCOUNT_RIFIUTATO':
      return null;
    case 'ACCOUNT_APPROVATO':
      return { name: 'home' };
    case 'NUOVA_REGISTRAZIONE':
      return { name: 'admin-approvals' };
    case 'COMPETENZA_APPROVATA':
    case 'COMPETENZA_RIFIUTATA':
      return { name: 'profile-edit' };
    default:
      return project;
  }
}
