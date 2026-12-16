<script setup lang="ts">
// AD2 · Utenti da approvare (RF-02): si approva solo chi ha verificato l'email; si può rifiutare chiunque sia in attesa.
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import Message from 'primevue/message';
import Toolbar from 'primevue/toolbar';
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { approveUser, bulkApproveUsers, listPendingUsers, type PendingUser, rejectUser } from '@/api/admin';
import { ApiError } from '@/api/client';
import ReasonDialog from '@/components/ReasonDialog.vue';
import { useAdminCountsStore } from '@/stores/adminCounts';

const { t, te } = useI18n();
const counts = useAdminCountsStore();
const dateFormat = new Intl.DateTimeFormat('it-IT', { dateStyle: 'short' });

const verified = ref<PendingUser[]>([]);
const unverified = ref<PendingUser[]>([]);
const selected = ref<PendingUser[]>([]);
const loading = ref(true);
const busy = ref(false);
const status = ref<string | null>(null);
const error = ref<string | null>(null);

const rejecting = ref<PendingUser | null>(null);
const rejectError = ref<string | null>(null);

onMounted(load);

async function load() {
  loading.value = true;
  try {
    ({ verified: verified.value, unverified: unverified.value } = await listPendingUsers());
    error.value = null;
  } catch {
    error.value = t('admin.errors.loadFailed');
  } finally {
    loading.value = false;
  }
}

const fullName = (u: PendingUser) => `${u.firstName} ${u.lastName}`;

function errorText(err: unknown): string {
  const key = err instanceof ApiError ? `admin.errors.${err.code}` : '';
  return key && te(key) ? t(key) : t('admin.errors.generic');
}

/** Toglie gli utenti decisi dalle liste e aggiorna i contatori del menu. */
function remove(ids: string[]) {
  const gone = new Set(ids);
  verified.value = verified.value.filter((u) => !gone.has(u.id));
  unverified.value = unverified.value.filter((u) => !gone.has(u.id));
  selected.value = selected.value.filter((u) => !gone.has(u.id));
  void counts.refresh();
}

async function approve(user: PendingUser) {
  busy.value = true;
  try {
    await approveUser(user.id);
    remove([user.id]);
    status.value = t('admin.approvals.done.approved', { name: fullName(user) });
    error.value = null;
  } catch (err) {
    error.value = errorText(err);
    status.value = null;
    await load(); // lo stato potrebbe essere cambiato (es. un altro admin ha già deciso)
  } finally {
    busy.value = false;
  }
}

async function approveSelected() {
  const ids = selected.value.map((u) => u.id);
  if (!ids.length) return;
  busy.value = true;
  try {
    const result = await bulkApproveUsers(ids);
    remove(result.approved);
    status.value = t('admin.approvals.done.bulkApproved', { count: result.approved.length });
    error.value = result.skipped.length ? t('admin.approvals.done.bulkSkipped', { count: result.skipped.length }) : null;
    if (result.skipped.length) await load();
  } catch (err) {
    error.value = errorText(err);
  } finally {
    busy.value = false;
  }
}

function openReject(user: PendingUser) {
  rejectError.value = null;
  rejecting.value = user;
}

async function confirmReject(reason: string | undefined) {
  const user = rejecting.value!;
  busy.value = true;
  rejectError.value = null;
  try {
    await rejectUser(user.id, reason);
    remove([user.id]);
    status.value = t('admin.approvals.done.rejected', { name: fullName(user) });
    error.value = null;
    rejecting.value = null;
  } catch (err) {
    rejectError.value = errorText(err);
  } finally {
    busy.value = false;
  }
}

const selectedCount = computed(() => selected.value.length);
</script>

<template>
  <section class="approvals">
    <h1>{{ t('admin.approvals.title') }}</h1>
    <p class="intro">{{ t('admin.approvals.intro') }}</p>

    <div aria-live="polite">
      <Message v-if="status" severity="success" :closable="false">{{ status }}</Message>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>

    <h2>{{ t('admin.approvals.verifiedTitle') }}</h2>
    <Toolbar>
      <template #start>
        <Button
          :label="t('admin.approvals.approveSelected', { count: selectedCount })"
          :disabled="selectedCount === 0 || busy"
          :loading="busy && selectedCount > 0"
          @click="approveSelected"
        />
      </template>
    </Toolbar>
    <DataTable
      v-model:selection="selected"
      :value="verified"
      :loading="loading"
      data-key="id"
      size="small"
      striped-rows
    >
      <template #empty>{{ t('admin.approvals.noneVerified') }}</template>
      <Column selection-mode="multiple" header-style="width: 3rem" />
      <Column :header="t('admin.approvals.columns.name')">
        <template #body="{ data }">{{ fullName(data) }}</template>
      </Column>
      <Column field="email" :header="t('admin.approvals.columns.email')" />
      <Column field="domain" :header="t('admin.approvals.columns.domain')" />
      <Column :header="t('admin.approvals.columns.studyPath')">
        <template #body="{ data }">{{ data.studyPath ?? '—' }}</template>
      </Column>
      <Column :header="t('admin.approvals.columns.registeredAt')">
        <template #body="{ data }">
          <time :datetime="data.createdAt">{{ dateFormat.format(new Date(data.createdAt)) }}</time>
        </template>
      </Column>
      <Column :header="t('admin.approvals.columns.actions')">
        <template #body="{ data }">
          <span class="inline">
            <Button
              :label="t('admin.approvals.approve')"
              :aria-label="`${t('admin.approvals.approve')}: ${fullName(data)}`"
              size="small"
              :disabled="busy"
              @click="approve(data)"
            />
            <Button
              :label="t('admin.approvals.reject')"
              :aria-label="`${t('admin.approvals.reject')}: ${fullName(data)}`"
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

    <h2>{{ t('admin.approvals.unverifiedTitle') }}</h2>
    <p class="hint">{{ t('admin.approvals.unverifiedHint') }}</p>
    <DataTable :value="unverified" :loading="loading" data-key="id" size="small" striped-rows>
      <template #empty>{{ t('admin.approvals.noneUnverified') }}</template>
      <Column :header="t('admin.approvals.columns.name')">
        <template #body="{ data }">{{ fullName(data) }}</template>
      </Column>
      <Column field="email" :header="t('admin.approvals.columns.email')" />
      <Column field="domain" :header="t('admin.approvals.columns.domain')" />
      <Column :header="t('admin.approvals.columns.registeredAt')">
        <template #body="{ data }">
          <time :datetime="data.createdAt">{{ dateFormat.format(new Date(data.createdAt)) }}</time>
        </template>
      </Column>
      <Column :header="t('admin.approvals.columns.actions')">
        <template #body="{ data }">
          <Button
            :label="t('admin.approvals.reject')"
            :aria-label="`${t('admin.approvals.reject')}: ${fullName(data)}`"
            size="small"
            severity="danger"
            outlined
            :disabled="busy"
            @click="openReject(data)"
          />
        </template>
      </Column>
    </DataTable>

    <ReasonDialog
      :visible="rejecting !== null"
      :title="t('admin.approvals.rejectTitle')"
      :description="rejecting ? t('admin.approvals.rejectDescription', { name: fullName(rejecting) }) : undefined"
      :confirm-label="t('admin.approvals.reject')"
      :error="rejectError"
      :loading="busy"
      @update:visible="(v) => !v && (rejecting = null)"
      @confirm="confirmReject"
    />
  </section>
</template>

<style scoped>
.approvals {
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
h2 {
  margin: 0.5rem 0 0;
  font-size: var(--nido-fs-lg);
}
.intro,
.hint {
  margin: 0;
  color: var(--p-text-muted-color);
}
.inline {
  display: inline-flex;
  gap: 0.5rem;
}
</style>
