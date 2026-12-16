<script setup lang="ts">
/** U10 · Lista delle chat: persona, anteprima dell'ultimo messaggio, ora e non letti; ricerca per nome. */
import Avatar from 'primevue/avatar';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Conversation } from '@/api/chat';
import searchIcon from '@/assets/icons/search.svg';
import AvailabilityDot from '@/components/AvailabilityDot.vue';
import MaskIcon from '@/components/layout/MaskIcon.vue';
import { useAuthStore } from '@/stores/auth';
import { messagePreview, timeLabel } from './format';

const props = defineProps<{ conversations: Conversation[]; activeId?: string }>();
const { t } = useI18n();
const auth = useAuthStore();
const query = ref('');

const name = (c: Conversation) => `${c.other.firstName} ${c.other.lastName}`;
const initials = (c: Conversation) => `${c.other.firstName[0] ?? ''}${c.other.lastName[0] ?? ''}`.toUpperCase();
const filtered = computed(() => {
  const q = query.value.trim().toLocaleLowerCase('it');
  return q ? props.conversations.filter((c) => name(c).toLocaleLowerCase('it').includes(q)) : props.conversations;
});
</script>

<template>
  <div class="list">
    <label class="search">
      <MaskIcon :src="searchIcon" :size="16" />
      <span class="sr-only">{{ t('chat.search') }}</span>
      <input v-model="query" type="search" :placeholder="t('chat.search')" maxlength="100">
    </label>

    <p v-if="!conversations.length" class="empty">{{ t('chat.empty') }}</p>
    <p v-else-if="!filtered.length" class="empty">{{ t('chat.noResults') }}</p>
    <ul v-else>
      <li v-for="c in filtered" :key="c.id">
        <RouterLink
          :to="{ name: 'chat-thread', params: { id: c.id } }"
          class="row"
          :class="{ active: c.id === activeId, unread: c.unreadCount > 0 }"
          :aria-current="c.id === activeId ? 'page' : undefined"
        >
          <span class="avatar">
            <Avatar v-if="c.other.avatarUrl" :image="c.other.avatarUrl" shape="circle" size="large" aria-hidden="true" />
            <Avatar v-else :label="initials(c)" shape="circle" size="large" aria-hidden="true" />
            <AvailabilityDot class="dot" :value="c.other.availability" />
          </span>
          <span class="text">
            <span class="name">
              {{ name(c) }}
              <span v-if="c.other.role === 'DOCENTE'" class="teacher">{{ t('userChip.teacher') }}</span>
            </span>
            <span v-if="c.lastMessage" class="preview">{{ messagePreview(c.lastMessage, auth.user?.id, t) }}</span>
          </span>
          <span class="meta">
            <time v-if="c.lastMessageAt" :datetime="c.lastMessageAt" class="time">{{ timeLabel(c.lastMessageAt, t) }}</time>
            <span v-if="c.unreadCount" class="count">
              {{ c.unreadCount }}<span class="sr-only"> {{ t('chat.unread', { count: c.unreadCount }) }}</span>
            </span>
          </span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}
.search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--nido-radius-field);
  background: var(--nido-surface-raised);
  color: var(--nido-text-subtle);
}
.search:focus-within {
  box-shadow: var(--nido-focus-ring);
}
.search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--nido-text);
  font: inherit;
  font-size: var(--nido-fs-md);
}
.empty {
  margin: 16px 4px;
  color: var(--nido-text-muted);
}
ul {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 16px;
  color: var(--nido-text);
  font-weight: 400;
  text-decoration: none;
}
.row:hover {
  background: var(--nido-surface-hover);
  text-decoration: none;
}
.row.active {
  background: var(--nido-accent-soft);
}
.avatar {
  position: relative;
  flex: none;
}
.dot {
  position: absolute;
  right: 0;
  bottom: 0;
}
.text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.name {
  font-weight: 600;
}
.teacher {
  margin-left: 6px;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--nido-violet-soft);
  color: var(--nido-violet-text);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
}
.preview {
  overflow: hidden;
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.unread .preview {
  color: var(--nido-text);
  font-weight: 600;
}
.meta {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}
.time {
  color: var(--nido-text-subtle);
  font-size: var(--nido-fs-xs);
}
.unread .time {
  color: var(--nido-accent-text);
}
.count {
  min-width: 20px;
  padding: 1px 6px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-accent);
  color: var(--nido-on-accent);
  font-size: var(--nido-fs-2xs);
  font-weight: 700;
  text-align: center;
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
