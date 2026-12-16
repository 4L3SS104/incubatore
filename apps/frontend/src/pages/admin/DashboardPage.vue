<script setup lang="ts">
// AD1 · Dashboard admin (RF-02): tre riquadri con le cose in attesa e le ultime 10 azioni del log.
import Card from 'primevue/card';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import Message from 'primevue/message';
import Skeleton from 'primevue/skeleton';
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { type AdminDashboard, getAdminDashboard } from '@/api/admin';
import { auditActionLabel, auditTarget } from './audit-log-format';

const { t, te } = useI18n();
const dateFormat = new Intl.DateTimeFormat('it-IT', { dateStyle: 'short', timeStyle: 'short' });

const data = ref<AdminDashboard | null>(null);
const failed = ref(false);

onMounted(async () => {
  try {
    data.value = await getAdminDashboard();
  } catch {
    failed.value = true;
  }
});

const cards = computed(() => [
  { key: 'pendingUsers', route: 'admin-approvals', count: data.value?.counts.pendingUsers },
  { key: 'openReports', route: 'admin-reports', count: data.value?.counts.openReports },
  { key: 'pendingSkills', route: 'admin-catalogs', count: data.value?.counts.pendingSkills },
]);
</script>

<template>
  <section class="dashboard">
    <h1>{{ t('admin.dashboard.title') }}</h1>

    <Message v-if="failed" severity="error" :closable="false">{{ t('admin.errors.loadFailed') }}</Message>

    <div class="cards">
      <Card v-for="card in cards" :key="card.key" class="count-card">
        <template #title>
          <h2 class="card-title">{{ t(`admin.dashboard.cards.${card.key}`) }}</h2>
        </template>
        <template #content>
          <Skeleton v-if="!data && !failed" width="3rem" height="2.5rem" />
          <p v-else class="count">{{ card.count ?? '—' }}</p>
        </template>
        <template #footer>
          <RouterLink :to="{ name: card.route }">{{ t(`admin.dashboard.links.${card.key}`) }}</RouterLink>
        </template>
      </Card>
    </div>

    <h2>{{ t('admin.dashboard.recentLog') }}</h2>
    <DataTable :value="data?.recentLog ?? []" :loading="!data && !failed" data-key="id" size="small" striped-rows>
      <template #empty>{{ t('admin.dashboard.noLog') }}</template>
      <Column :header="t('admin.log.columns.date')">
        <template #body="{ data: row }">
          <time :datetime="row.createdAt">{{ dateFormat.format(new Date(row.createdAt)) }}</time>
        </template>
      </Column>
      <Column :header="t('admin.log.columns.admin')">
        <template #body="{ data: row }">{{ row.admin.firstName }} {{ row.admin.lastName }}</template>
      </Column>
      <Column :header="t('admin.log.columns.action')">
        <template #body="{ data: row }">{{ auditActionLabel(row.action, t, te) }}</template>
      </Column>
      <Column :header="t('admin.log.columns.target')">
        <template #body="{ data: row }">{{ auditTarget(row) }}</template>
      </Column>
      <Column :header="t('admin.log.columns.reason')">
        <template #body="{ data: row }">{{ row.reason ?? '—' }}</template>
      </Column>
    </DataTable>
    <RouterLink :to="{ name: 'admin-log' }">{{ t('admin.dashboard.allLog') }}</RouterLink>
  </section>
</template>

<style scoped>
.dashboard {
  padding: 1.5rem 1rem;
  max-width: 64rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
h1 {
  margin: 0;
  font-size: var(--nido-fs-xl);
}
h2 {
  margin: 0.5rem 0 0;
  font-size: var(--nido-fs-lg);
}
.cards {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
}
.card-title {
  margin: 0;
  font-size: var(--nido-fs-md);
}
.count {
  margin: 0;
  font-size: var(--nido-fs-2xl);
  font-weight: 700;
}
</style>
