<script setup lang="ts">
// Competenze del catalogo per l'admin: filtri, aggiungi, rinomina o sposta di area, disattiva/riattiva.
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import ToggleSwitch from 'primevue/toggleswitch';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { catalogErrorKey } from '@/api/catalog-errors';
import {
  adminCreateSkill,
  adminListEntries,
  adminListSkills,
  adminUpdateSkill,
  type AdminSkill,
  type CatalogEntry,
  type SkillStatus,
} from '@/api/catalog';

const { t } = useI18n();

const rows = ref<AdminSkill[]>([]);
const areas = ref<CatalogEntry[]>([]);
const loading = ref(true);
const busy = ref(false);
const status = ref<string | null>(null);
const error = ref<string | null>(null);

const filter = reactive<{ areaId: string | null; status: SkillStatus | null; q: string }>({
  areaId: null,
  status: null,
  q: '',
});
const statuses: SkillStatus[] = ['APPROVATA', 'PROPOSTA', 'RIFIUTATA'];
const statusOptions = computed(() => statuses.map((s) => ({ value: s, label: t(`admin.catalogs.status.${s}`) })));
const activeAreas = computed(() => areas.value.filter((a) => a.active));

const newSkill = reactive<{ name: string; areaId: string | null }>({ name: '', areaId: null });
const newErrors = reactive<{ name: string | null; areaId: string | null }>({ name: null, areaId: null });

const editingRows = ref<AdminSkill[]>([]);
const draft = reactive<{ name: string; areaId: string }>({ name: '', areaId: '' });

onMounted(async () => {
  try {
    areas.value = await adminListEntries('skill-areas');
  } catch {
    error.value = t('catalog.errors.loadFailed');
  }
  await load();
});

let searchTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => [filter.areaId, filter.status],
  () => load(),
);
watch(
  () => filter.q,
  () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(load, 300);
  },
);

async function load() {
  loading.value = true;
  try {
    rows.value = await adminListSkills({
      areaId: filter.areaId ?? undefined,
      status: filter.status ?? undefined,
      q: filter.q.trim() || undefined,
    });
  } catch {
    error.value = t('catalog.errors.loadFailed');
  } finally {
    loading.value = false;
  }
}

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

function replace(skill: AdminSkill) {
  rows.value = rows.value.map((row) => (row.id === skill.id ? skill : row));
}

async function add() {
  newErrors.name = newSkill.name.trim() ? null : t('catalog.errors.required');
  newErrors.areaId = newSkill.areaId ? null : t('catalog.errors.required');
  if (newErrors.name || newErrors.areaId) {
    document.getElementById(newErrors.name ? 'new-skill-name' : 'new-skill-area')?.focus();
    return;
  }
  await run(async () => {
    const created = await adminCreateSkill(newSkill.name.trim(), newSkill.areaId!);
    newSkill.name = '';
    await load();
    return t('admin.catalogs.done.created', { name: created.name });
  });
}

function startEdit(row: AdminSkill) {
  draft.name = row.name;
  draft.areaId = row.area.id;
  editingRows.value = [row];
}

async function saveEdit(row: AdminSkill) {
  if (!draft.name.trim()) {
    error.value = t('catalog.errors.required');
    return;
  }
  const changes: { name?: string; areaId?: string } = {};
  if (draft.name.trim() !== row.name) changes.name = draft.name.trim();
  if (draft.areaId !== row.area.id) changes.areaId = draft.areaId;
  await run(async () => {
    const updated = Object.keys(changes).length ? await adminUpdateSkill(row.id, changes) : row;
    replace(updated);
    editingRows.value = [];
    return t('admin.catalogs.done.updated', { name: updated.name });
  });
}

async function toggle(row: AdminSkill, active: boolean) {
  await run(async () => {
    const updated = await adminUpdateSkill(row.id, { active });
    replace(updated);
    return t(active ? 'admin.catalogs.done.activated' : 'admin.catalogs.done.deactivated', { name: updated.name });
  });
}

const severity = (s: SkillStatus) => (s === 'APPROVATA' ? 'success' : s === 'PROPOSTA' ? 'warn' : 'secondary');
</script>

<template>
  <div class="skills">
    <form class="toolbar" novalidate @submit.prevent="add">
      <div class="field grow">
        <label for="new-skill-name">{{ t('admin.catalogs.add.skills') }}</label>
        <InputText
          id="new-skill-name"
          v-model="newSkill.name"
          maxlength="80"
          :invalid="!!newErrors.name"
          :aria-invalid="newErrors.name ? true : undefined"
          :aria-describedby="newErrors.name ? 'new-skill-name-error' : undefined"
        />
        <small v-if="newErrors.name" id="new-skill-name-error" class="error">{{ newErrors.name }}</small>
      </div>
      <div class="field">
        <label id="new-skill-area-label" for="new-skill-area">{{ t('admin.catalogs.columns.area') }}</label>
        <Select
          v-model="newSkill.areaId"
          input-id="new-skill-area"
          label-id="new-skill-area-label"
          :options="activeAreas"
          option-label="name"
          option-value="id"
          :invalid="!!newErrors.areaId"
        />
        <small v-if="newErrors.areaId" class="error">{{ newErrors.areaId }}</small>
      </div>
      <Button type="submit" :label="t('admin.catalogs.add.submit')" :disabled="busy" />
    </form>

    <div class="toolbar filters">
      <div class="field grow">
        <label for="skills-search">{{ t('admin.catalogs.filters.search') }}</label>
        <InputText id="skills-search" v-model="filter.q" type="search" maxlength="80" />
      </div>
      <div class="field">
        <label id="skills-area-label" for="skills-area">{{ t('admin.catalogs.filters.area') }}</label>
        <Select
          v-model="filter.areaId"
          input-id="skills-area"
          label-id="skills-area-label"
          :options="areas"
          option-label="name"
          option-value="id"
          :placeholder="t('admin.catalogs.filters.allAreas')"
          show-clear
        />
      </div>
      <div class="field">
        <label id="skills-status-label" for="skills-status">{{ t('admin.catalogs.filters.status') }}</label>
        <Select
          v-model="filter.status"
          input-id="skills-status"
          label-id="skills-status-label"
          :options="statusOptions"
          option-label="label"
          option-value="value"
          :placeholder="t('admin.catalogs.filters.allStatuses')"
          show-clear
        />
      </div>
    </div>

    <div aria-live="polite">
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
            v-model="draft.name"
            maxlength="80"
            :aria-label="t('admin.catalogs.columns.name')"
            autofocus
            @keydown.enter.prevent="saveEdit(data)"
            @keydown.esc.prevent="editingRows = []"
          />
        </template>
      </Column>

      <Column :header="t('admin.catalogs.columns.area')">
        <template #body="{ data }">{{ data.area.name }}</template>
        <template #editor>
          <Select
            v-model="draft.areaId"
            :options="activeAreas"
            option-label="name"
            option-value="id"
            :aria-label="t('admin.catalogs.columns.area')"
          />
        </template>
      </Column>

      <Column :header="t('admin.catalogs.columns.status')">
        <template #body="{ data }">
          <Tag :value="t(`admin.catalogs.status.${data.status}`)" :severity="severity(data.status)" />
        </template>
        <template #editor="{ data }">
          <Tag :value="t(`admin.catalogs.status.${data.status}`)" :severity="severity(data.status)" />
        </template>
      </Column>

      <Column :header="t('admin.catalogs.columns.active')">
        <template #body="{ data }">
          <span v-if="data.status === 'APPROVATA'" class="inline">
            <ToggleSwitch
              :model-value="data.active"
              :aria-label="t('admin.catalogs.toggleActive', { name: data.name })"
              :disabled="busy"
              @update:model-value="(value: boolean) => toggle(data, value)"
            />
            <span>{{ data.active ? t('admin.catalogs.activeOn') : t('admin.catalogs.activeOff') }}</span>
          </span>
        </template>
      </Column>

      <Column :header="t('admin.catalogs.columns.actions')">
        <template #body="{ data }">
          <Button
            v-if="data.status === 'APPROVATA'"
            :label="t('admin.catalogs.edit')"
            :aria-label="t('admin.catalogs.editRow', { name: data.name })"
            size="small"
            text
            :disabled="busy"
            @click="startEdit(data)"
          />
        </template>
        <template #editor="{ data }">
          <span class="inline">
            <Button :label="t('admin.catalogs.save')" size="small" :disabled="busy" @click="saveEdit(data)" />
            <Button
              :label="t('admin.catalogs.cancel')"
              size="small"
              severity="secondary"
              text
              @click="editingRows = []"
            />
          </span>
        </template>
      </Column>
    </DataTable>
  </div>
</template>

<style scoped>
.skills {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.75rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  min-width: 12rem;
}
.grow {
  flex: 1 1 16rem;
}
label {
  font-weight: 600;
}
.error {
  color: var(--nido-danger-text);
}
.inline {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
