<script setup lang="ts">
/**
 * Layout dell'area admin (AD1–AD7): menu laterale con i contatori delle cose in attesa.
 * Su schermi stretti il menu diventa una riga di link scorrevole sopra la pagina.
 */
import Badge from 'primevue/badge';
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useAdminCountsStore } from '@/stores/adminCounts';

const { t } = useI18n();
const route = useRoute();
const admin = useAdminCountsStore();

// Contatori aggiornati a ogni cambio di pagina dell'area admin.
watch(
  () => route.name,
  () => admin.refresh(),
  { immediate: true },
);

// Su mobile il menu è una riga che scorre: la voce della pagina aperta deve restare in vista.
const menu = ref<HTMLElement | null>(null);
watch(
  () => route.name,
  async () => {
    await nextTick();
    menu.value?.querySelector('.menu-link.active')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  },
  { immediate: true },
);

const items = computed(() => [
  { name: 'admin-dashboard', label: t('admin.menu.dashboard'), count: 0 },
  { name: 'admin-approvals', label: t('admin.menu.approvals'), count: admin.counts?.pendingUsers ?? 0 },
  { name: 'admin-users', label: t('admin.menu.users'), count: 0 },
  { name: 'admin-domains', label: t('admin.menu.domains'), count: 0 },
  { name: 'admin-catalogs', label: t('admin.menu.catalogs'), count: admin.counts?.pendingSkills ?? 0 },
  { name: 'admin-reports', label: t('admin.menu.reports'), count: admin.counts?.openReports ?? 0 },
  { name: 'admin-log', label: t('admin.menu.log'), count: 0 },
]);
</script>

<template>
  <div class="admin">
    <nav ref="menu" class="admin-menu" :aria-label="t('admin.menu.label')">
      <ul>
        <li v-for="item in items" :key="item.name">
          <RouterLink :to="{ name: item.name }" class="menu-link" exact-active-class="active">
            <span>{{ item.label }}</span>
            <Badge
              v-if="item.count > 0"
              :value="item.count"
              severity="warn"
              :aria-label="t('admin.menu.pending', { count: item.count })"
            />
          </RouterLink>
        </li>
      </ul>
    </nav>
    <div class="admin-content">
      <RouterView />
    </div>
  </div>
</template>

<style scoped>
.admin {
  display: flex;
  flex-direction: column;
}
.admin-menu ul {
  display: flex;
  gap: 4px;
  margin: 0;
  padding: 8px;
  list-style: none;
  overflow-x: auto;
  border-bottom: 1px solid var(--nido-border);
}
.menu-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 10px;
  color: var(--nido-text);
  font-size: var(--nido-fs-sm);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}
.menu-link:hover,
.menu-link:focus-visible {
  background: var(--nido-surface-raised);
}
.menu-link.active {
  background: var(--nido-accent-soft);
  color: var(--nido-accent);
  font-weight: 600;
}
/* Margini e larghezza massima uguali per tutte le pagine admin (le pagine non ne mettono di loro). */
.admin-content {
  flex: 1;
  min-width: 0;
  padding: 24px 16px 32px;
}
.admin-content > :deep(*) {
  max-width: 72rem;
}
@media (min-width: 48rem) {
  /* Il menu a sinistra con la linea a tutta altezza, anche quando la pagina è più lunga dello schermo. */
  .admin {
    flex-direction: row;
    min-height: calc(100vh - 69px);
  }
  .admin-menu {
    width: 15rem;
    flex-shrink: 0;
    border-right: 1px solid var(--nido-border);
  }
  .admin-menu ul {
    position: sticky;
    top: 0;
    flex-direction: column;
    border-bottom: none;
  }
  .admin-content {
    padding: 24px 32px 40px;
  }
}
</style>
