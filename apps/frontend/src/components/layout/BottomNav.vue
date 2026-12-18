<script setup lang="ts">
/**
 * Barra in basso su mobile (componente Figma "Barra in basso (mobile) · Nido"), come Instagram.
 * Utente: Home · Esplora · Nuovo · Chat · Profilo (la Casella si apre dalla campanella in alto). Admin: Home · Esplora · Admin · Casella.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import bellIcon from '@/assets/icons/bell.svg';
import chatIcon from '@/assets/icons/chat.svg';
import eggNew from '@/assets/icons/egg-new.svg';
import homeIcon from '@/assets/icons/home.svg';
import searchIcon from '@/assets/icons/search.svg';
import { useAuthStore } from '@/stores/auth';
import { useChatStore } from '@/stores/chat';
import { useNotificationsStore } from '@/stores/notifications';
import MaskIcon from './MaskIcon.vue';

const { t } = useI18n();
const auth = useAuthStore();
const route = useRoute();
const notifications = useNotificationsStore();
const chat = useChatStore();
const isAdmin = computed(() => auth.user?.role === 'ADMIN');
const initials = computed(() => `${auth.user?.firstName[0] ?? ''}${auth.user?.lastName[0] ?? ''}`.toUpperCase());
</script>

<template>
  <nav v-if="auth.user && !route.meta.hideBottomNav" class="bottom" :aria-label="t('nav.main')">
    <RouterLink :to="{ name: 'home' }" class="item" exact-active-class="active">
      <MaskIcon :src="homeIcon" :size="24" />
      <span>{{ t('nav.home') }}</span>
    </RouterLink>
    <RouterLink :to="{ name: 'explore' }" class="item" active-class="active">
      <MaskIcon :src="searchIcon" :size="24" />
      <span>{{ t('nav.explore') }}</span>
    </RouterLink>
    <RouterLink v-if="isAdmin" :to="{ name: 'admin-dashboard' }" class="item" active-class="active">
      <span class="admin-badge" aria-hidden="true">A</span>
      <span>{{ t('nav.adminShort') }}</span>
    </RouterLink>
    <RouterLink v-else :to="{ name: 'project-new' }" class="item" active-class="active">
      <img :src="eggNew" alt="" width="26" height="30">
      <span>{{ t('nav.new') }}</span>
    </RouterLink>
    <RouterLink v-if="!isAdmin" :to="{ name: 'chat' }" class="item" active-class="active">
      <span class="with-count">
        <MaskIcon :src="chatIcon" :size="24" />
        <span v-if="chat.unreadCount" class="count">{{ chat.unreadCount }}</span>
      </span>
      <span>
        {{ t('nav.chat') }}<span v-if="chat.unreadCount" class="sr-only">, {{ t('nav.unreadChats', { count: chat.unreadCount }) }}</span>
      </span>
    </RouterLink>
    <RouterLink v-else :to="{ name: 'inbox' }" class="item" active-class="active">
      <span class="with-count">
        <MaskIcon :src="bellIcon" :size="24" />
        <span v-if="notifications.unreadCount" class="count">{{ notifications.unreadCount }}</span>
      </span>
      <span>
        {{ t('nav.inbox') }}<span v-if="notifications.unreadCount" class="sr-only">, {{ t('nav.unreadCount', { count: notifications.unreadCount }) }}</span>
      </span>
    </RouterLink>
    <RouterLink v-if="!isAdmin" :to="{ name: 'my-profile' }" class="item" active-class="active">
      <span class="avatar" aria-hidden="true">
        <img v-if="auth.user.avatarUrl" :src="auth.user.avatarUrl" alt="">
        <template v-else>{{ initials }}</template>
      </span>
      <span>{{ t('nav.profile') }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.bottom {
  display: none;
}
@media (max-width: 48rem) {
  .bottom {
    position: fixed;
    inset: auto 0 0;
    z-index: 10;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 10px 18px calc(10px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--nido-border);
    background: var(--nido-surface);
  }
}
.item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 56px;
  padding: 6px 10px;
  border-radius: 14px;
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-2xs);
  font-weight: 500;
  text-decoration: none;
}
.item:focus-visible {
  outline: 2px solid var(--nido-accent);
}
.item.active {
  background: var(--nido-accent-soft);
  color: var(--nido-accent);
  font-weight: 600;
}
.item img {
  height: 24px;
  width: auto;
}
.with-count {
  position: relative;
  display: inline-flex;
}
.count {
  position: absolute;
  top: -5px;
  left: 14px;
  padding: 1px 5px;
  border-radius: 99px;
  background: var(--nido-accent);
  color: var(--nido-on-accent);
  font-size: var(--nido-fs-2xs);
  font-weight: 700;
}
.avatar,
.admin-badge {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--nido-surface-raised);
  color: var(--nido-text);
  font-size: var(--nido-fs-2xs);
  font-weight: 700;
}
.avatar img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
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
