<script setup lang="ts">
/**
 * Layout dell'area admin (AD1–AD7): menu laterale con i contatori delle cose in attesa.
 * Su schermi stretti il menu diventa una riga di link scorrevole sopra la pagina.
 */
import Badge from 'primevue/badge';
import { computed, watch } from 'vue';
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
    <nav class="admin-menu" :aria-label="t('admin.menu.label')">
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
  gap: 0.25rem;
  margin: 0;
  padding: 0.5rem;
  list-style: none;
  overflow-x: auto;
  border-bottom: 1px solid var(--p-content-border-color);
}
.menu-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  color: inherit;
  text-decoration: none;
  white-space: nowrap;
}
.menu-link:hover,
.menu-link:focus-visible {
  background: var(--p-content-hover-background);
}
.menu-link.active {
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
  font-weight: 600;
}
.admin-content {
  flex: 1;
  min-width: 0;
}
@media (min-width: 48rem) {
  .admin {
    flex-direction: row;
    align-items: flex-start;
  }
  .admin-menu {
    position: sticky;
    top: 0;
    width: 15rem;
    flex-shrink: 0;
  }
  .admin-menu ul {
    flex-direction: column;
    border-bottom: none;
    border-right: 1px solid var(--p-content-border-color);
    min-height: calc(100vh - 4rem);
  }
}
</style>
