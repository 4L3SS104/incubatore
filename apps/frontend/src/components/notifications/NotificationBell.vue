<script setup lang="ts">
/**
 * Campanella (RF-15): contatore delle non lette e anteprima delle ultime 5 in un Popover,
 * con "Segna tutte come lette" e "Vedi tutte" (Casella › Notifiche). La chat non passa da qui.
 */
import Button from 'primevue/button';
import Message from 'primevue/message';
import OverlayBadge from 'primevue/overlaybadge';
import Popover from 'primevue/popover';
import ProgressSpinner from 'primevue/progressspinner';
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import type { AppNotification } from '@/api/notifications';
import { useNotificationsStore } from '@/stores/notifications';
import BellIcon from './BellIcon.vue';
import { notificationLink } from './format';
import NotificationItem from './NotificationItem.vue';

const { t } = useI18n();
const router = useRouter();
const store = useNotificationsStore();
const id = useId();
const popover = ref<InstanceType<typeof Popover> | null>(null);
const open = ref(false);
const failed = ref(false);

const label = computed(() =>
  store.unreadCount > 0 ? t('notifications.bellUnread', { count: store.unreadCount }, store.unreadCount) : t('notifications.bell'),
);
const badge = computed(() => (store.unreadCount > 99 ? '99+' : String(store.unreadCount)));

// Annuncio per i lettori di schermo solo quando arrivano notifiche nuove (non a ogni lettura).
const announcement = ref('');
watch(
  () => store.unreadCount,
  (now, before) => {
    if (now > (before ?? 0)) announcement.value = t('notifications.arrived', { count: now }, now);
  },
);

async function toggle(event: Event) {
  popover.value?.toggle(event);
}

async function onShow() {
  open.value = true;
  failed.value = false;
  try {
    await store.loadLatest();
  } catch {
    failed.value = true;
  }
}

async function openNotification(n: AppNotification) {
  popover.value?.hide();
  try {
    await store.markRead(n);
  } catch {
    // Se non si riesce a segnarla, si apre lo stesso.
  }
  const link = notificationLink(n);
  if (link) await router.push(link);
}

async function readAll() {
  try {
    await store.markAllRead();
  } catch {
    failed.value = true;
  }
}

async function seeAll() {
  popover.value?.hide();
  await router.push({ name: 'inbox', query: { scheda: 'notifiche' } });
}
</script>

<template>
  <div class="bell">
    <OverlayBadge v-if="store.unreadCount > 0" :value="badge" severity="danger" size="small">
      <Button
        text
        rounded
        severity="secondary"
        class="bell-button"
        :aria-label="label"
        aria-haspopup="dialog"
        :aria-expanded="open"
        :aria-controls="`${id}-panel`"
        @click="toggle"
      >
        <BellIcon />
      </Button>
    </OverlayBadge>
    <Button
      v-else
      text
      rounded
      severity="secondary"
      class="bell-button"
      :aria-label="label"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-controls="`${id}-panel`"
      @click="toggle"
    >
      <BellIcon />
    </Button>
    <span class="sr-only" aria-live="polite">{{ announcement }}</span>

    <Popover ref="popover" @show="onShow" @hide="open = false">
      <div :id="`${id}-panel`" class="panel" role="dialog" :aria-labelledby="`${id}-title`">
        <div class="panel-head">
          <h2 :id="`${id}-title`">{{ t('notifications.title') }}</h2>
          <Button
            v-if="store.unreadCount > 0"
            :label="t('notifications.readAll')"
            size="small"
            text
            @click="readAll"
          />
        </div>
        <div v-if="store.loadingLatest && !store.latest.length" class="center">
          <ProgressSpinner style="width: 2rem; height: 2rem" :aria-label="t('notifications.loading')" />
        </div>
        <Message v-else-if="failed" severity="error" :closable="false">{{ t('notifications.loadFailed') }}</Message>
        <p v-else-if="!store.latest.length" class="empty">{{ t('notifications.empty') }}</p>
        <ul v-else class="list">
          <li v-for="n in store.latest" :key="n.id">
            <NotificationItem :notification="n" compact @open="openNotification" />
          </li>
        </ul>
        <Button :label="t('notifications.seeAll')" size="small" outlined class="see-all" @click="seeAll" />
      </div>
    </Popover>
  </div>
</template>

<style scoped>
.bell {
  display: inline-flex;
}
.bell-button {
  width: 2.5rem;
  height: 2.5rem;
}
.panel {
  width: min(24rem, calc(100vw - 2rem));
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
h2 {
  margin: 0;
  font-size: var(--nido-fs-md);
}
.list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  max-height: 60vh;
  overflow-y: auto;
}
.empty {
  margin: 0.5rem 0;
  color: var(--p-text-muted-color);
}
.center {
  display: flex;
  justify-content: center;
  padding: 1rem;
}
.see-all {
  align-self: stretch;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
