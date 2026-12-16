<script setup lang="ts">
/**
 * Barra in alto (frame Figma "D1 · Barra in alto").
 * Desktop: logo, ricerca rapida (porta a Esplora), Home · Esplora · Chat (admin: Casella), Nuovo progetto, campanella, account.
 * Mobile: logo, campanella (porta alla Casella) e account; le altre voci sono nella barra in basso (`BottomNav`).
 */
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import eggNewWhite from '@/assets/icons/egg-new-white.svg';
import homeIcon from '@/assets/icons/home.svg';
import logoEgg from '@/assets/icons/logo-egg.svg';
import chatIcon from '@/assets/icons/chat.svg';
import searchIcon from '@/assets/icons/search.svg';
import NotificationBell from '@/components/notifications/NotificationBell.vue';
import { useAuthStore } from '@/stores/auth';
import { useChatStore } from '@/stores/chat';
import { useNotificationsStore } from '@/stores/notifications';
import AccountMenu from './AccountMenu.vue';
import MaskIcon from './MaskIcon.vue';

const { t } = useI18n();
const auth = useAuthStore();
const notifications = useNotificationsStore();
const chat = useChatStore();
const router = useRouter();

const quickSearch = ref('');
/** Ricerca rapida: apre Esplora con il testo cercato. */
function search() {
  const q = quickSearch.value.trim();
  void router.push({ name: 'explore', query: q ? { q } : {} });
  quickSearch.value = '';
}
</script>

<template>
  <header class="topbar">
    <RouterLink :to="{ name: 'home' }" class="logo" :aria-label="t('nav.home')">
      <img :src="logoEgg" alt="" width="18" height="21">
      <span>{{ t('app.name') }}</span>
    </RouterLink>

    <template v-if="auth.user">
      <form class="quick-search desktop" role="search" @submit.prevent="search">
        <label class="field">
          <span class="sr-only">{{ t('nav.searchLabel') }}</span>
          <MaskIcon :src="searchIcon" :size="18" />
          <input v-model="quickSearch" type="search" :placeholder="t('nav.searchPlaceholder')" maxlength="100">
        </label>
      </form>

      <nav class="links desktop" :aria-label="t('nav.main')">
        <RouterLink :to="{ name: 'home' }" class="link" exact-active-class="active">
          <MaskIcon :src="homeIcon" :size="20" />
          {{ t('nav.home') }}
        </RouterLink>
        <RouterLink :to="{ name: 'explore' }" class="link" active-class="active">
          <MaskIcon :src="searchIcon" :size="20" />
          {{ t('nav.explore') }}
        </RouterLink>
        <RouterLink v-if="auth.user.role !== 'ADMIN'" :to="{ name: 'chat' }" class="link" active-class="active">
          <MaskIcon :src="chatIcon" :size="20" />
          {{ t('nav.chat') }}
          <span v-if="chat.unreadCount" class="count">
            {{ chat.unreadCount }}<span class="sr-only"> {{ t('nav.unreadChatsShort') }}</span>
          </span>
        </RouterLink>
        <RouterLink v-else :to="{ name: 'inbox' }" class="link" active-class="active">
          {{ t('nav.inbox') }}
          <span v-if="notifications.unreadCount" class="count">
            {{ notifications.unreadCount }}<span class="sr-only"> {{ t('nav.unread') }}</span>
          </span>
        </RouterLink>
        <RouterLink v-if="auth.user.role === 'ADMIN'" :to="{ name: 'admin-dashboard' }" class="link" active-class="active">
          {{ t('nav.admin') }}
        </RouterLink>
      </nav>

      <div class="right">
        <RouterLink v-if="auth.user.role !== 'ADMIN'" :to="{ name: 'project-new' }" class="new desktop">
          <img :src="eggNewWhite" alt="" width="15" height="18">
          {{ t('nav.newProject') }}
        </RouterLink>
        <NotificationBell :class="{ desktop: auth.user.role === 'ADMIN' }" />
        <AccountMenu />
      </div>
    </template>
  </header>
</template>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 12px 32px;
  border-bottom: 1px solid var(--nido-border);
  background: var(--nido-surface);
}
.logo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--nido-text);
  font-size: var(--nido-fs-xl);
  font-weight: 700;
  text-decoration: none;
}
.quick-search {
  width: 360px;
  max-width: 30vw;
}
.field {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 14px;
  border-radius: 12px;
  background: var(--nido-surface-raised);
  color: var(--nido-text-subtle);
}
.field:focus-within {
  outline: 2px solid var(--nido-accent);
}
.field input {
  flex: 1;
  min-width: 0;
  padding: 10px 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--nido-text);
  font: inherit;
  font-size: var(--nido-fs-md);
}
.field input::placeholder {
  color: var(--nido-text-subtle);
}
.links {
  display: flex;
  gap: 6px;
  margin-left: auto;
}
.link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 10px;
  color: var(--nido-text);
  font-size: var(--nido-fs-sm);
  font-weight: 500;
  text-decoration: none;
}
.link.active {
  background: var(--nido-accent-soft);
  color: var(--nido-accent);
  font-weight: 600;
}
.link:focus-visible,
.new:focus-visible,
.logo:focus-visible {
  outline: 2px solid var(--nido-accent);
  outline-offset: 2px;
}
.count {
  padding: 1px 6px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-accent);
  color: var(--nido-on-accent);
  font-size: var(--nido-fs-2xs);
  font-weight: 700;
}
.right {
  display: flex;
  align-items: center;
  gap: 24px;
}
.new {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 16px;
  border-radius: 12px;
  background: var(--nido-accent);
  color: var(--nido-on-accent);
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  text-decoration: none;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

/* Mobile: barra sottile con logo e account; le voci passano nella barra in basso. */
@media (max-width: 48rem) {
  .topbar {
    padding: 10px 16px;
  }
  .desktop {
    display: none;
  }
  .right {
    margin-left: auto;
  }
}
</style>
