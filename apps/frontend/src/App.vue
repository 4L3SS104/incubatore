<script setup lang="ts">
import Button from 'primevue/button';
import ProgressSpinner from 'primevue/progressspinner';
import { watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import NidoLogo from '@/components/NidoLogo.vue';
import NotificationBell from '@/components/notifications/NotificationBell.vue';
import MyRequestsDialog from '@/components/requests/MyRequestsDialog.vue';
import { useAuthStore } from '@/stores/auth';
import { useNotificationsStore } from '@/stores/notifications';

const { t } = useI18n();
const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const notifications = useNotificationsStore();

// Contatore della campanella (RF-15): parte con il login, si ferma al logout, si aggiorna a ogni cambio di pagina.
watch(
  () => auth.user?.id,
  (userId) => (userId ? notifications.start() : notifications.stop()),
  { immediate: true },
);
watch(
  () => route.fullPath,
  () => {
    if (auth.user) void notifications.refreshCount();
  },
);

async function logout() {
  await auth.logout();
  await router.replace({ name: 'login' });
}
</script>

<template>
  <!-- All'avvio si aspetta il refresh della sessione (RF-04): niente pagina "da ospite" per un attimo. -->
  <div v-if="!auth.ready" class="restoring" role="status" aria-live="polite">
    <ProgressSpinner :aria-label="t('auth.restoring')" />
    <span class="sr-only">{{ t('auth.restoring') }}</span>
  </div>

  <template v-else>
    <header class="topbar">
      <RouterLink :to="{ name: 'home' }" :aria-label="t('nav.home')"><NidoLogo /></RouterLink>
      <nav v-if="auth.user" class="actions">
        <RouterLink v-if="auth.user.role === 'ADMIN'" :to="{ name: 'admin-dashboard' }">{{ t('nav.admin') }}</RouterLink>
        <RouterLink v-else v-slot="{ navigate, href }" :to="{ name: 'project-new' }" custom>
          <Button as="a" :href="href" :label="t('nav.newProject')" size="small" @click="navigate" />
        </RouterLink>
        <RouterLink :to="{ name: 'inbox' }">{{ t('nav.inbox') }}</RouterLink>
        <NotificationBell />
        <RouterLink v-if="auth.user.role !== 'ADMIN'" :to="{ name: 'my-profile' }">{{ t('nav.profile') }}</RouterLink>
        <Button :label="t('nav.logout')" severity="secondary" text @click="logout" />
      </nav>
    </header>
    <main>
      <RouterView />
    </main>
    <MyRequestsDialog v-if="auth.user && auth.user.role !== 'ADMIN'" />
  </template>
</template>

<style scoped>
.restoring {
  display: grid;
  place-items: center;
  min-height: 100vh;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--p-content-border-color);
}
.topbar a {
  color: inherit;
  text-decoration: none;
}
.actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.25rem 0.75rem;
}
</style>
