<script setup lang="ts">
/**
 * Casella › Notifiche (RF-15): tutte le mie notifiche, dalla più recente, a pagine.
 * Filtro Tutte / Non lette, "Segna tutte come lette", "Carica altre".
 */
import Button from 'primevue/button';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import SelectButton from 'primevue/selectbutton';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { type AppNotification, getNotifications, markAllNotificationsRead, markNotificationRead } from '@/api/notifications';
import { useNotificationsStore } from '@/stores/notifications';
import { notificationLink } from './format';
import NotificationItem from './NotificationItem.vue';

const { t } = useI18n();
const router = useRouter();
const store = useNotificationsStore();

const items = ref<AppNotification[]>([]);
const nextCursor = ref<string | null>(null);
const onlyUnread = ref(false);
const loading = ref(true);
const loadingMore = ref(false);
const error = ref<string | null>(null);
const status = ref<string | null>(null);

const filterOptions = computed(() => [
  { value: false, label: t('notifications.filters.all') },
  { value: true, label: t('notifications.filters.unread') },
]);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const page = await getNotifications({ unread: onlyUnread.value });
    items.value = page.items;
    nextCursor.value = page.nextCursor;
    store.unreadCount = page.unreadCount;
  } catch {
    error.value = t('notifications.loadFailed');
  } finally {
    loading.value = false;
  }
}

async function loadMore() {
  if (!nextCursor.value) return;
  loadingMore.value = true;
  try {
    const page = await getNotifications({ cursor: nextCursor.value, unread: onlyUnread.value });
    items.value = [...items.value, ...page.items];
    nextCursor.value = page.nextCursor;
  } catch {
    error.value = t('notifications.loadFailed');
  } finally {
    loadingMore.value = false;
  }
}

onMounted(load);
watch(onlyUnread, load);

async function open(n: AppNotification) {
  if (!n.readAt) {
    try {
      const updated = await markNotificationRead(n.id);
      items.value = items.value.map((x) => (x.id === updated.id ? updated : x));
      store.unreadCount = Math.max(0, store.unreadCount - 1);
    } catch {
      // Si apre lo stesso.
    }
  }
  const link = notificationLink(n);
  if (link) await router.push(link);
}

async function readAll() {
  try {
    const { updated } = await markAllNotificationsRead();
    const now = new Date().toISOString();
    items.value = onlyUnread.value ? [] : items.value.map((n) => (n.readAt ? n : { ...n, readAt: now }));
    if (onlyUnread.value) nextCursor.value = null;
    store.unreadCount = 0;
    status.value = t('notifications.allRead', { count: updated }, updated);
  } catch {
    error.value = t('notifications.loadFailed');
  }
}
</script>

<template>
  <div class="notifications">
    <div class="toolbar">
      <SelectButton
        v-model="onlyUnread"
        :options="filterOptions"
        option-label="label"
        option-value="value"
        :allow-empty="false"
        :aria-label="t('notifications.filters.label')"
      />
      <Button
        :label="t('notifications.readAll')"
        size="small"
        outlined
        :disabled="store.unreadCount === 0"
        @click="readAll"
      />
    </div>

    <div aria-live="polite">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Message v-else-if="status" severity="success" :closable="false">{{ status }}</Message>
    </div>

    <div v-if="loading" class="center">
      <ProgressSpinner style="width: 2.5rem; height: 2.5rem" :aria-label="t('notifications.loading')" />
    </div>
    <p v-else-if="!items.length" class="empty">
      {{ onlyUnread ? t('notifications.emptyUnread') : t('notifications.empty') }}
    </p>
    <ul v-else class="list">
      <li v-for="n in items" :key="n.id">
        <NotificationItem :notification="n" @open="open" />
      </li>
    </ul>

    <Button
      v-if="nextCursor && !loading"
      :label="t('notifications.loadMore')"
      outlined
      class="more"
      :loading="loadingMore"
      @click="loadMore"
    />
  </div>
</template>

<style scoped>
.notifications {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}
.list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.empty {
  color: var(--p-text-muted-color);
}
.center {
  display: flex;
  justify-content: center;
  padding: 1.5rem;
}
.more {
  align-self: center;
}
</style>
