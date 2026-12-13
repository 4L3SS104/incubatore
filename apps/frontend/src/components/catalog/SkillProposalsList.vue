<script setup lang="ts">
// Competenze proposte dagli utenti: Approva (anche correggendo nome o area) o Rifiuta (motivo facoltativo).
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Select from 'primevue/select';
import Textarea from 'primevue/textarea';
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { catalogErrorKey } from '@/api/catalog-errors';
import {
  adminApproveSkill,
  adminListEntries,
  adminListProposals,
  adminRejectSkill,
  type AdminSkill,
  type CatalogEntry,
} from '@/api/catalog';

const emit = defineEmits<{ changed: [count: number] }>();
const { t } = useI18n();
const dateFormat = new Intl.DateTimeFormat('it-IT', { dateStyle: 'short' });

const rows = ref<AdminSkill[]>([]);
const areas = ref<CatalogEntry[]>([]);
const loading = ref(true);
const busy = ref(false);
const status = ref<string | null>(null);
const error = ref<string | null>(null);

const activeAreas = computed(() => areas.value.filter((a) => a.active));

const approving = ref<AdminSkill | null>(null);
const approveForm = reactive({ name: '', areaId: '' });
const rejecting = ref<AdminSkill | null>(null);
const rejectReason = ref('');
const dialogError = ref<string | null>(null);

onMounted(async () => {
  try {
    [rows.value, areas.value] = await Promise.all([adminListProposals(), adminListEntries('skill-areas')]);
  } catch {
    error.value = t('catalog.errors.loadFailed');
  } finally {
    loading.value = false;
  }
});

function proposer(row: AdminSkill): string {
  const name = row.proposedBy ? `${row.proposedBy.firstName} ${row.proposedBy.lastName}` : '—';
  return t('admin.catalogs.proposedBy', { name, date: dateFormat.format(new Date(row.createdAt)) });
}

function openApprove(row: AdminSkill) {
  approveForm.name = row.name;
  approveForm.areaId = row.area.id;
  dialogError.value = null;
  approving.value = row;
}

function openReject(row: AdminSkill) {
  rejectReason.value = '';
  dialogError.value = null;
  rejecting.value = row;
}

/** Toglie la proposta dall'elenco e aggiorna il contatore della scheda. */
function removeRow(id: string) {
  rows.value = rows.value.filter((row) => row.id !== id);
  emit('changed', rows.value.length);
}

async function decide(action: () => Promise<string>, close: () => void) {
  busy.value = true;
  dialogError.value = null;
  try {
    status.value = await action();
    error.value = null;
    close();
  } catch (err) {
    dialogError.value = t(catalogErrorKey(err));
  } finally {
    busy.value = false;
  }
}

function approve() {
  const row = approving.value!;
  if (!approveForm.name.trim()) {
    dialogError.value = t('catalog.errors.required');
    return;
  }
  const changes: { name?: string; areaId?: string } = {};
  if (approveForm.name.trim() !== row.name) changes.name = approveForm.name.trim();
  if (approveForm.areaId !== row.area.id) changes.areaId = approveForm.areaId;
  return decide(
    async () => {
      const approved = await adminApproveSkill(row.id, changes);
      removeRow(row.id);
      return t('admin.catalogs.done.approved', { name: approved.name });
    },
    () => (approving.value = null),
  );
}

function reject() {
  const row = rejecting.value!;
  return decide(
    async () => {
      await adminRejectSkill(row.id, rejectReason.value.trim() || undefined);
      removeRow(row.id);
      return t('admin.catalogs.done.rejected', { name: row.name });
    },
    () => (rejecting.value = null),
  );
}
</script>

<template>
  <div class="proposals">
    <div aria-live="polite">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Message v-else-if="status" severity="success" :closable="false">{{ status }}</Message>
    </div>

    <DataTable :value="rows" :loading="loading" data-key="id" size="small" striped-rows>
      <template #empty>{{ t('admin.catalogs.noProposals') }}</template>
      <Column field="name" :header="t('admin.catalogs.columns.name')" />
      <Column :header="t('admin.catalogs.columns.area')">
        <template #body="{ data }">{{ data.area.name }}</template>
      </Column>
      <Column :header="t('admin.catalogs.columns.proposedBy')">
        <template #body="{ data }">{{ proposer(data) }}</template>
      </Column>
      <Column :header="t('admin.catalogs.columns.actions')">
        <template #body="{ data }">
          <span class="inline">
            <Button
              :label="t('admin.catalogs.approve')"
              :aria-label="`${t('admin.catalogs.approve')}: ${data.name}`"
              size="small"
              :disabled="busy"
              @click="openApprove(data)"
            />
            <Button
              :label="t('admin.catalogs.reject')"
              :aria-label="`${t('admin.catalogs.reject')}: ${data.name}`"
              size="small"
              severity="danger"
              outlined
              :disabled="busy"
              @click="openReject(data)"
            />
          </span>
        </template>
      </Column>
    </DataTable>

    <Dialog
      :visible="approving !== null"
      modal
      :header="t('admin.catalogs.approveTitle')"
      :style="{ width: 'min(30rem, 95vw)' }"
      @update:visible="(v: boolean) => !v && (approving = null)"
    >
      <form class="dialog-form" novalidate @submit.prevent="approve">
        <p class="hint">{{ t('admin.catalogs.approveHint') }}</p>
        <div class="field">
          <label for="approve-name">{{ t('admin.catalogs.columns.name') }}</label>
          <InputText id="approve-name" v-model="approveForm.name" maxlength="80" autofocus />
        </div>
        <div class="field">
          <label id="approve-area-label" for="approve-area">{{ t('admin.catalogs.columns.area') }}</label>
          <Select
            v-model="approveForm.areaId"
            input-id="approve-area"
            label-id="approve-area-label"
            :options="activeAreas"
            option-label="name"
            option-value="id"
          />
        </div>
        <Message v-if="dialogError" severity="error" :closable="false">{{ dialogError }}</Message>
        <div class="dialog-actions">
          <Button :label="t('admin.catalogs.cancel')" severity="secondary" text @click="approving = null" />
          <Button type="submit" :label="t('admin.catalogs.approve')" :loading="busy" />
        </div>
      </form>
    </Dialog>

    <Dialog
      :visible="rejecting !== null"
      modal
      :header="t('admin.catalogs.rejectTitle')"
      :style="{ width: 'min(30rem, 95vw)' }"
      @update:visible="(v: boolean) => !v && (rejecting = null)"
    >
      <form class="dialog-form" novalidate @submit.prevent="reject">
        <p>
          <strong>{{ rejecting?.name }}</strong>
        </p>
        <div class="field">
          <label for="reject-reason">{{ t('admin.catalogs.rejectReason') }}</label>
          <Textarea id="reject-reason" v-model="rejectReason" rows="3" maxlength="500" auto-resize />
        </div>
        <Message v-if="dialogError" severity="error" :closable="false">{{ dialogError }}</Message>
        <div class="dialog-actions">
          <Button :label="t('admin.catalogs.cancel')" severity="secondary" text @click="rejecting = null" />
          <Button type="submit" :label="t('admin.catalogs.reject')" severity="danger" :loading="busy" />
        </div>
      </form>
    </Dialog>
  </div>
</template>

<style scoped>
.proposals {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.inline,
.dialog-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
}
.dialog-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
label {
  font-weight: 600;
}
.hint {
  margin: 0;
  color: var(--p-text-muted-color);
}
</style>
