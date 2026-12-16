import { defineStore } from 'pinia';
import { io, type Socket } from 'socket.io-client';
import { ref } from 'vue';
import { type ChatMessage, getChatUnreadCount } from '@/api/chat';
import { useAuthStore } from './auth';

type Listener = (message: ChatMessage) => void;

/**
 * Chat in tempo reale: WebSocket `/chat` (Socket.IO, autenticato con l'access token) e contatore delle chat
 * con messaggi non letti. Parte al login, si ferma al logout. L'admin non usa la chat.
 * Se il WebSocket non passa, Socket.IO ripiega da solo sul long polling.
 */
export const useChatStore = defineStore('chat', () => {
  const auth = useAuthStore();
  const unreadCount = ref(0);
  const listeners = new Set<Listener>();
  let socket: Socket | null = null;

  async function refreshCount() {
    try {
      unreadCount.value = (await getChatUnreadCount()).unreadCount;
    } catch {
      // Il contatore è solo un aiuto: si riprova al prossimo messaggio o cambio di pagina.
    }
  }

  /** Avvisa chi ascolta (la pagina Chat) di un messaggio nuovo. */
  function emit(message: ChatMessage) {
    for (const listener of listeners) listener(message);
    if (message.senderId !== auth.user?.id) void refreshCount();
  }

  /** Ascolta i messaggi nuovi; restituisce la funzione per smettere. */
  function onMessage(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  async function start() {
    stop();
    if (!auth.user || auth.user.role === 'ADMIN') return;
    // Il token si legge a ogni (ri)connessione: dopo un refresh si usa quello nuovo.
    socket = io('/chat', { auth: (cb) => cb({ token: auth.accessToken }) });
    socket.on('message:new', (message: ChatMessage) => emit(message));
    await refreshCount();
  }

  function stop() {
    socket?.disconnect();
    socket = null;
    unreadCount.value = 0;
  }

  return { unreadCount, refreshCount, onMessage, emit, start, stop };
});
