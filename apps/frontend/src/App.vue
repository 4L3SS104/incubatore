<script setup lang="ts">
import ProgressSpinner from 'primevue/progressspinner';
import { watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import AppTopBar from '@/components/layout/AppTopBar.vue';
import SkipLink from '@/components/layout/SkipLink.vue';
import BottomNav from '@/components/layout/BottomNav.vue';
import MyRequestsDialog from '@/components/requests/MyRequestsDialog.vue';
import { useAuthStore } from '@/stores/auth';
import { useChatStore } from '@/stores/chat';
import { useNotificationsStore } from '@/stores/notifications';

const { t } = useI18n();
const auth = useAuthStore();
const route = useRoute();
const notifications = useNotificationsStore();
const chat = useChatStore();

// Contatore della campanella (RF-15): parte con il login, si ferma al logout, si aggiorna a ogni cambio di pagina.
watch(
  () => auth.user?.id,
  (userId) => (userId ? notifications.start() : notifications.stop()),
  { immediate: true },
);
// Chat: WebSocket e contatore delle chat non lette, solo per Studente e Docente.
watch(
  () => auth.user?.id,
  (userId) => (userId ? void chat.start() : chat.stop()),
  { immediate: true },
);
watch(
  () => route.fullPath,
  () => {
    if (auth.user) void notifications.refreshCount();
    if (auth.user && auth.user.role !== 'ADMIN') void chat.refreshCount();
  },
);
</script>

<template>
  <!-- All'avvio si aspetta il refresh della sessione (RF-04): niente pagina "da ospite" per un attimo. -->
  <div v-if="!auth.ready" class="restoring" role="status" aria-live="polite">
    <ProgressSpinner :aria-label="t('auth.restoring')" />
    <span class="sr-only">{{ t('auth.restoring') }}</span>
  </div>

  <template v-else>
    <SkipLink />
    <AppTopBar />
    <main id="contenuto" tabindex="-1" :class="{ 'with-bottom-nav': auth.user && !route.meta.hideBottomNav }">
      <RouterView />
    </main>
    <BottomNav />
    <MyRequestsDialog v-if="auth.user && auth.user.role !== 'ADMIN'" />
  </template>
</template>

<style scoped>
/* Il contenuto riceve il focus solo da "Salta al contenuto": niente bordo attorno a tutta la pagina. */
main:focus {
  outline: none;
}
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
/* Su mobile la barra in basso è fissa: il contenuto non deve finirci sotto. */
@media (max-width: 48rem) {
  main.with-bottom-nav {
    padding-bottom: calc(84px + env(safe-area-inset-bottom));
  }
}
</style>
