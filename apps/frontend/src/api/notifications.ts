import { api } from './client';

// ─── RF-15 · Notifiche ───

/** Tutti i tipi di notifica (enum `NotificationType` del backend). */
export const NOTIFICATION_TYPES = [
  'CANDIDATURA_RICEVUTA',
  'CANDIDATURA_ACCETTATA',
  'CANDIDATURA_RIFIUTATA',
  'CANDIDATURA_SCADUTA',
  'CANDIDATURA_ANNULLATA',
  'INVITO_RICEVUTO',
  'INVITO_ACCETTATO',
  'INVITO_RIFIUTATO',
  'INVITO_SCADUTO',
  'INVITO_ANNULLATO',
  'MEMBRO_RIMOSSO',
  'MEMBRO_USCITO',
  'PROPRIETA_PASSATA',
  'STATO_PROGETTO_CAMBIATO',
  'PROGETTO_ELIMINATO',
  'ACCOUNT_APPROVATO',
  'ACCOUNT_RIFIUTATO',
  'COMPETENZA_APPROVATA',
  'COMPETENZA_RIFIUTATA',
  'NUOVA_REGISTRAZIONE',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface AppNotification {
  id: string;
  type: NotificationType;
  /** Id e nomi per comporre testo e link: il testo non arriva dal backend. */
  payload: Record<string, unknown>;
  /** UTC ISO 8601, null se non letta */
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsPage {
  items: AppNotification[];
  nextCursor: string | null;
  unreadCount: number;
}

export function getNotifications(options: { cursor?: string | null; limit?: number; unread?: boolean } = {}) {
  const search = new URLSearchParams();
  if (options.cursor) search.set('cursor', options.cursor);
  if (options.limit) search.set('limit', String(options.limit));
  if (options.unread) search.set('unread', 'true');
  const query = search.toString();
  return api<NotificationsPage>(`/me/notifications${query ? `?${query}` : ''}`);
}

export const getUnreadCount = () => api<{ unreadCount: number }>('/me/notifications/unread-count');
export const markNotificationRead = (id: string) =>
  api<AppNotification>(`/me/notifications/${id}/read`, { method: 'POST', body: '{}' });
export const markAllNotificationsRead = () =>
  api<{ updated: number }>('/me/notifications/read-all', { method: 'POST', body: '{}' });
