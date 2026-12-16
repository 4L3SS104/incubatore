import { api } from './client';
import type { UserChipData } from './projects';

// ─── Chat diretta tra due persone, solo testo (extra) ───

export type MessageStatus = 'VISIBILE' | 'ELIMINATO' | 'NASCOSTO';

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  /** null se eliminato o nascosto dalla moderazione */
  body: string | null;
  status: MessageStatus;
  /** UTC ISO 8601 */
  createdAt: string;
}

export interface Conversation {
  id: string;
  /** L'altra persona della chat */
  other: UserChipData;
  /** false se l'altra persona è sospesa */
  canWrite: boolean;
  unreadCount: number;
  lastMessage: ChatMessage | null;
  lastMessageAt: string | null;
}

export interface MessagesPage {
  /** Dal più vecchio al più nuovo */
  items: ChatMessage[];
  /** Cursore per i messaggi più vecchi; null se non ce ne sono */
  nextCursor: string | null;
}

/** Lunghezza massima di un messaggio (la controlla anche il backend). */
export const MESSAGE_MAX_LENGTH = 2000;

export const listConversations = () => api<Conversation[]>('/conversations');
export const getConversation = (id: string) => api<Conversation>(`/conversations/${id}`);
export const getChatUnreadCount = () => api<{ unreadCount: number }>('/conversations/unread-count');

/** Apre la chat con una persona, o quella che esiste già. */
export const openConversation = (userId: string) =>
  api<Conversation>('/conversations', { method: 'POST', body: JSON.stringify({ userId }) });

export function getMessages(id: string, cursor?: string | null) {
  const query = cursor ? `?${new URLSearchParams({ cursor }).toString()}` : '';
  return api<MessagesPage>(`/conversations/${id}/messages${query}`);
}

export const sendMessage = (id: string, body: string) =>
  api<ChatMessage>(`/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify({ body }) });

export const markConversationRead = (id: string) => api<void>(`/conversations/${id}/read`, { method: 'POST', body: '{}' });
