<script setup lang="ts">
/**
 * AD7 · Log admin (RF-03): chi, azione, su cosa (con link), motivo, quando.
 * Filtri per admin, azione e periodo; paginazione lato server. Sola lettura.
 */
import Column from 'primevue/column';
import DataTable, { type DataTablePageEvent } from 'primevue/datatable';
import DatePicker from 'primevue/datepicker';
import Message from 'primevue/message';
import Select from 'primevue/select';
import { computed, onMounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ADMIN_ACTIONS, type AdminUser, type AuditLogEntry, listAdminUsers, listAuditLog } from '@/api/admin';
import { auditActionLabel, auditDetail, auditTarget, auditTargetLink, dayRangeToIso } from './audit-log-format';

const PAGE_SIZE = 20;

const { t, te } = useI18n();
const id = useId();
const dateFormat = new Intl.DateTimeFormat('it-IT', { dateStyle: 'short', timeStyle: 'short' });

const entries = ref<AuditLogEntry[]>([]);
const total = ref(0);
const page = ref(1);
const loading = ref(true);
const error = ref<string | null>(null);

const adminId = ref<string | null>(null);
const action = ref<string | null>(null);
const range = ref<(Date | null)[] | null>(null);

const admins = ref<AdminUser[]>([]);
const adminOptions = computed(() => admins.value.map((a) => ({ value: a.id, label: `${a.firstName} ${a.lastName}` })));
const actionOptions = computed(() => ADMIN_ACTIONS.map((a) => ({ value: a, label: auditActionLabel(a, t, te) })));

onMounted(async () => {
  void load();
  try {
    // Tutti gli admin, anche declassati dopo: chi ha agito resta nel log, ma il filtro offre chi è admin oggi.
    admins.value = (await listAdminUsers({ role: 'ADMIN', pageSize: 100 })).items;
  } catch {
    // Il filtro per admin resta vuoto: la pagina funziona lo stesso.
  }
});

let requestId = 0;
async function load() {
  const current = ++requestId;
  loading.value = true;
  try {
    const result = await listAuditLog({
      page: page.value,
      pageSize: PAGE_SIZE,
      adminId: adminId.value,
      action: action.value,
      ...dayRangeToIso(range.value),
    });
    if (current !== requestId) return;
    entries.value = result.items;
    total.value = result.total;
    error.value = null;
  } catch {
    if (current === requestId) error.value = t('admin.errors.loadFailed');
  } finally {
    if (current === requestId) loading.value = false;
  }
}

watch([adminId, action], () => {
  page.value = 1;
  void load();
});
// Il periodo si applica quando è completo (o vuotato), non al primo clic.
watch(range, (value) => {
  if (value && value[0] && !value[1]) return;
  page.value = 1;
  void load();
});

function onPage(event: DataTablePageEvent) {
  page.value = event.page + 1;
  void load();
}
</script>

<template>
  <section class="log">
    <h1>{{ t('admin.log.title') }}</h1>

    <div class="filters" role="search">
      <div class="field">
        <label :id="`${id}-admin-label`" :for="`${id}-admin`">{{ t('admin.log.filters.admin') }}</label>
        <Select
          v-model="adminId"
          :input-id="`${id}-admin`"
          :aria-labelledby="`${id}-admin-label`"
          :options="adminOptions"
          option-label="label"
          option-value="value"
          show-clear
          :placeholder="t('admin.log.filters.all')"
        />
      </div>
      <div class="field">
        <label :id="`${id}-action-label`" :for="`${id}-action`">{{ t('admin.log.filters.action') }}</label>
        <Select
          v-model="action"
          :input-id="`${id}-action`"
          :aria-labelledby="`${id}-action-label`"
          :options="actionOptions"
          option-label="label"
          option-value="value"
          show-clear
          :placeholder="t('admin.log.filters.all')"
        />
      </div>
      <div class="field">
        <label :for="`${id}-range`">{{ t('admin.log.filters.period') }}</label>
        <DatePicker
          v-model="range"
          :input-id="`${id}-range`"
          selection-mode="range"
          :manual-input="false"
          date-format="dd/mm/yy"
          :max-date="new Date()"
          show-button-bar
          :placeholder="t('admin.log.filters.anyPeriod')"
        />
      </div>
    </div>

    <div aria-live="polite">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <p class="sr-only">{{ loading ? '' : t('admin.log.count', { count: total }, total) }}</p>
    </div>

    <DataTable
      :value="entries"
      lazy
      paginator
      :rows="PAGE_SIZE"
      :total-records="total"
      :first="(page - 1) * PAGE_SIZE"
      :loading="loading"
      data-key="id"
      size="small"
      striped-rows
      @page="onPage"
    >
      <template #empty>{{ t('admin.log.empty') }}</template>
      <Column :header="t('admin.log.columns.date')">
        <template #body="{ data: row }">
          <time :datetime="row.createdAt">{{ dateFormat.format(new Date(row.createdAt)) }}</time>
        </template>
      </Column>
      <Column :header="t('admin.log.columns.admin')">
        <template #body="{ data: row }">{{ row.admin.firstName }} {{ row.admin.lastName }}</template>
      </Column>
      <Column :header="t('admin.log.columns.action')">
        <template #body="{ data: row }">
          <span class="action">{{ auditActionLabel(row.action, t, te) }}</span>
          <small v-if="auditDetail(row, t, te)" class="detail">{{ auditDetail(row, t, te) }}</small>
        </template>
      </Column>
      <Column :header="t('admin.log.columns.target')">
        <template #body="{ data: row }">
          <RouterLink v-if="auditTargetLink(row)" :to="auditTargetLink(row)!">{{ auditTarget(row) }}</RouterLink>
          <span v-else>{{ auditTarget(row) }}</span>
        </template>
      </Column>
      <Column :header="t('admin.log.columns.reason')">
        <template #body="{ data: row }">{{ row.reason ?? '—' }}</template>
      </Column>
    </DataTable>
  </section>
</template>

<style scoped>
.log {
  padding: 1.5rem 1rem;
  max-width: 72rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
h1 {
  margin: 0;
  font-size: var(--nido-fs-xl);
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 12rem;
}
label {
  font-weight: 600;
  font-size: var(--nido-fs-sm);
}
.action {
  display: block;
}
.detail {
  color: var(--p-text-muted-color);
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
