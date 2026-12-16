<script setup lang="ts">
// Percorsi di studio o aree (stessa forma: nome + attivo). Aggiungi, rinomina, disattiva/riattiva.
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import ToggleSwitch from 'primevue/toggleswitch';
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { catalogErrorKey } from '@/api/catalog-errors';
import {
  adminCreateEntry,
  adminListEntries,
  adminUpdateEntry,
  type CatalogEntry,
  type CatalogEntryKind,
} from '@/api/catalog';

const props = defineProps<{ kind: CatalogEntryKind }>();
const { t } = useI18n();

const rows = ref<CatalogEntry[]>([]);
const loading = ref(true);
const editingRows = ref<CatalogEntry[]>([]);
const draftName = ref('');
const newName = ref('');
const newNameError = ref<string | null>(null);
const busy = ref(false);
const status = ref<string | null>(null);
const error = ref<string | null>(null);

const inputId = `new-${props.kind}`;

onMounted(load);

async function load() {
  loading.value = true;
  try {
    rows.value = await adminListEntries(props.kind);
  } catch {
    error.value = t('catalog.errors.loadFailed');
  } finally {
    loading.value = false;
  }
}

/** Esegue un'operazione mostrando l'esito (letto anche dal lettore di schermo). */
async function run(action: () => Promise<string>) {
  busy.value = true;
  status.value = null;
  error.value = null;
  try {
    status.value = await action();
  } catch (err) {
    error.value = t(catalogErrorKey(err));
  } finally {
    busy.value = false;
  }
}

function replace(entry: CatalogEntry) {
  rows.value = rows.value.map((row) => (row.id === entry.id ? entry : row));
}

async function add() {
  newNameError.value = newName.value.trim() ? null : t('catalog.errors.required');
  if (newNameError.value) {
    document.getElementById(inputId)?.focus();
    return;
  }
  await run(async () => {
    const created = await adminCreateEntry(props.kind, newName.value.trim());
    rows.value = [...rows.value, created].sort((a, b) => a.name.localeCompare(b.name, 'it'));
    newName.value = '';
    return t('admin.catalogs.done.created', { name: created.name });
  });
}

function startEdit(row: CatalogEntry) {
  draftName.value = row.name;
  editingRows.value = [row];
}

function cancelEdit() {
  editingRows.value = [];
}

async function saveEdit(row: CatalogEntry) {
  const name = draftName.value.trim();
  if (!name) {
    error.value = t('catalog.errors.required');
    return;
  }
  await run(async () => {
    const updated = await adminUpdateEntry(props.kind, row.id, { name });
    replace(updated);
    editingRows.value = [];
    return t('admin.catalogs.done.updated', { name: updated.name });
  });
}

async function toggle(row: CatalogEntry, active: boolean) {
  await run(async () => {
    const updated = await adminUpdateEntry(props.kind, row.id, { active });
    replace(updated);
    return t(active ? 'admin.catalogs.done.activated' : 'admin.catalogs.done.deactivated', { name: updated.name });
  });
}
</script>

<template>
  <div class="entries">
    <form class="add" novalidate @submit.prevent="add">
      <div class="field">
        <label :for="inputId">{{ t(`admin.catalogs.add.${kind}`) }}</label>
        <InputText
          :id="inputId"
          v-model="newName"
          maxlength="80"
          :invalid="!!newNameError"
          :aria-invalid="newNameError ? true : undefined"
          :aria-describedby="newNameError ? `${inputId}-error` : undefined"
        />
        <small v-if="newNameError" :id="`${inputId}-error`" class="error">{{ newNameError }}</small>
      </div>
      <Button type="submit" :label="t('admin.catalogs.add.submit')" :disabled="busy" />
    </form>

    <div aria-live="polite" class="feedback">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Message v-else-if="status" severity="success" :closable="false">{{ status }}</Message>
    </div>

    <DataTable
      v-model:editing-rows="editingRows"
      :value="rows"
      :loading="loading"
      data-key="id"
      edit-mode="row"
      size="small"
      striped-rows
    >
      <template #empty>{{ t('admin.catalogs.empty') }}</template>

      <Column field="name" :header="t('admin.catalogs.columns.name')">
        <template #body="{ data }">{{ data.name }}</template>
        <template #editor="{ data }">
          <InputText
            v-model="draftName"
            maxlength="80"
            :aria-label="t('admin.catalogs.columns.name')"
            autofocus
            @keydown.enter.prevent="saveEdit(data)"
            @keydown.esc.prevent="cancelEdit"
          />
        </template>
      </Column>

      <Column :header="t('admin.catalogs.columns.active')">
        <template #body="{ data }">
          <span class="active">
            <ToggleSwitch
              :model-value="data.active"
              :aria-label="t('admin.catalogs.toggleActive', { name: data.name })"
              :disabled="busy"
              @update:model-value="(value: boolean) => toggle(data, value)"
            />
            <span>{{ data.active ? t('admin.catalogs.activeOn') : t('admin.catalogs.activeOff') }}</span>
          </span>
        </template>
        <template #editor="{ data }">
          {{ data.active ? t('admin.catalogs.activeOn') : t('admin.catalogs.activeOff') }}
        </template>
      </Column>

      <Column :header="t('admin.catalogs.columns.actions')">
        <template #body="{ data }">
          <Button
            :label="t('admin.catalogs.edit')"
            :aria-label="t('admin.catalogs.editRow', { name: data.name })"
            size="small"
            text
            :disabled="busy"
            @click="startEdit(data)"
          />
        </template>
        <template #editor="{ data }">
          <span class="row-actions">
            <Button :label="t('admin.catalogs.save')" size="small" :disabled="busy" @click="saveEdit(data)" />
            <Button :label="t('admin.catalogs.cancel')" size="small" severity="secondary" text @click="cancelEdit" />
          </span>
        </template>
      </Column>
    </DataTable>
  </div>
</template>

<style scoped>
.entries {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.add {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.75rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  flex: 1 1 16rem;
}
label {
  font-weight: 600;
}
.error {
  color: var(--nido-danger-text);
}
.active,
.row-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
