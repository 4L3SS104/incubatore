import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  type AppNotification,
  getNotifications,
  getUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/api/notifications';

/** Ogni quanto si aggiorna il contatore della campanella (RF-15: polling 30–60 s). */
export const POLL_MS = 45_000;
/** Quante notifiche mostra l'anteprima della campanella. */
export const PREVIEW_SIZE = 5;

/**
 * Contatore della campanella e anteprima delle ultime notifiche (RF-15).
 * Il contatore si aggiorna a intervalli, quando la scheda del browser torna visibile e a ogni cambio di pagina.
 */
export const useNotificationsStore = defineStore('notifications', () => {
  const unreadCount = ref(0);
  const latest = ref<AppNotification[]>([]);
  const loadingLatest = ref(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  async function refreshCount() {
    try {
      unreadCount.value = (await getUnreadCount()).unreadCount;
    } catch {
      // Il contatore è solo un aiuto: se non arriva, si riprova al giro dopo.
    }
  }

  async function loadLatest() {
    loadingLatest.value = true;
    try {
      const page = await getNotifications({ limit: PREVIEW_SIZE });
      latest.value = page.items;
      unreadCount.value = page.unreadCount;
    } finally {
      loadingLatest.value = false;
    }
  }

  /** Segna come letta e aggiorna contatore e anteprima. */
  async function markRead(notification: AppNotification) {
    if (notification.readAt) return;
    const updated = await markNotificationRead(notification.id);
    latest.value = latest.value.map((n) => (n.id === updated.id ? updated : n));
    unreadCount.value = Math.max(0, unreadCount.value - 1);
  }

  async function markAllRead() {
    await markAllNotificationsRead();
    const now = new Date().toISOString();
    latest.value = latest.value.map((n) => (n.readAt ? n : { ...n, readAt: now }));
    unreadCount.value = 0;
  }

  function onVisible() {
    if (document.visibilityState === 'visible') void refreshCount();
  }

  function start() {
    stop();
    void refreshCount();
    timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refreshCount();
    }, POLL_MS);
    document.addEventListener('visibilitychange', onVisible);
  }

  /** Al logout: niente più richieste e niente dati dell'utente di prima. */
  function stop() {
    if (timer) clearInterval(timer);
    timer = undefined;
    document.removeEventListener('visibilitychange', onVisible);
    unreadCount.value = 0;
    latest.value = [];
  }

  return { unreadCount, latest, loadingLatest, refreshCount, loadLatest, markRead, markAllRead, start, stop };
});
