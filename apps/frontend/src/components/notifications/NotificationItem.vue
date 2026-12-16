<script setup lang="ts">
/**
 * Una notifica (campanella e Casella): testo composto da it.json, motivazione se c'è, quando.
 * Non letta = sfondo evidenziato + pallino + "non letta" per chi usa un lettore di schermo.
 * Il click la segna come letta e apre la cosa collegata.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import type { AppNotification } from '@/api/notifications';
import { useAuthStore } from '@/stores/auth';
import { relativeTime } from '@/utils/relative-time';
import { notificationLink, notificationNote, notificationText } from './format';

const props = defineProps<{ notification: AppNotification; compact?: boolean }>();
const emit = defineEmits<{ open: [notification: AppNotification] }>();

const { t } = useI18n();
const router = useRouter();
const auth = useAuthStore();

const text = computed(() => {
  const { key, params } = notificationText(props.notification, t, auth.user?.id);
  return t(key, params);
});
const note = computed(() => notificationNote(props.notification));
const link = computed(() => notificationLink(props.notification));
const href = computed(() => (link.value ? router.resolve(link.value).href : undefined));
const unread = computed(() => !props.notification.readAt);

function open(event: MouseEvent) {
  // Ctrl/⌘-clic: si lascia fare al browser (nuova scheda), ma la notifica si segna lo stesso.
  if (!(event.ctrlKey || event.metaKey || event.shiftKey)) event.preventDefault();
  emit('open', props.notification);
}
</script>

<template>
  <component
    :is="href ? 'a' : 'button'"
    :href="href"
    :type="href ? undefined : 'button'"
    class="notification"
    :class="{ unread, compact }"
    @click="open"
  >
    <span class="dot" aria-hidden="true" />
    <span class="body">
      <span class="text">
        <span v-if="unread" class="sr-only">{{ t('notifications.unread') }}: </span>{{ text }}
      </span>
      <span v-if="note" class="note">«{{ note }}»</span>
      <time class="when" :datetime="notification.createdAt">{{ relativeTime(notification.createdAt) }}</time>
    </span>
  </component>
</template>

<style scoped>
.notification {
  display: flex;
  gap: 0.6rem;
  width: 100%;
  padding: 0.75rem;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.notification:hover,
.notification:focus-visible {
  background: var(--p-content-hover-background);
}
.notification.unread {
  background: var(--p-highlight-background);
}
.notification.compact {
  padding: 0.55rem 0.6rem;
}
.dot {
  flex: 0 0 0.55rem;
  height: 0.55rem;
  margin-top: 0.45rem;
  border-radius: 50%;
}
.unread .dot {
  background: var(--p-primary-color);
}
.body {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}
.unread .text {
  font-weight: 600;
}
.note {
  color: var(--p-text-muted-color);
  font-style: italic;
  overflow-wrap: anywhere;
}
.when {
  color: var(--p-text-muted-color);
  font-size: var(--nido-fs-sm);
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
