<script setup lang="ts">
/**
 * AD4 · Domini email ammessi (RF-03): aggiungi, attiva / disattiva (mai cancellare).
 * Un dominio disattivato blocca solo le nuove registrazioni.
 */
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import ToggleSwitch from 'primevue/toggleswitch';
import { onMounted, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { addDomain, type EmailDomain, listDomains, setDomainActive } from '@/api/admin';
import { ApiError } from '@/api/client';

const { t, te } = useI18n();
const id = useId();
const dateFormat = new Intl.DateTimeFormat('it-IT', { dateStyle: 'short' });

const domains = ref<EmailDomain[]>([]);
const loading = ref(true);
const status = ref<string | null>(null);
const error = ref<string | null>(null);

const newDomain = ref('');
const adding = ref(false);
const addError = ref<string | null>(null);
const busyId = ref<string | null>(null);

onMounted(load);

async function load() {
  loading.value = true;
  try {
    domains.value = await listDomains();
    error.value = null;
  } catch {
    error.value = t('admin.errors.loadFailed');
  } finally {
    loading.value = false;
  }
}

function errorText(err: unknown): string {
  const key = err instanceof ApiError ? `admin.errors.${err.code}` : '';
  return key && te(key) ? t(key) : t('admin.errors.generic');
}

async function add() {
  const domain = newDomain.value.trim();
  if (!domain) {
    addError.value = t('admin.errors.DOMAIN_INVALID');
    return;
  }
  adding.value = true;
  try {
    const created = await addDomain(domain);
    domains.value = [...domains.value, created].sort((a, b) => a.domain.localeCompare(b.domain));
    newDomain.value = '';
    addError.value = null;
    status.value = t('admin.domains.done.added', { domain: created.domain });
  } catch (err) {
    addError.value = errorText(err);
  } finally {
    adding.value = false;
  }
}

async function toggle(domain: EmailDomain, active: boolean) {
  busyId.value = domain.id;
  try {
    const updated = await setDomainActive(domain.id, active);
    domains.value = domains.value.map((d) => (d.id === updated.id ? updated : d));
    status.value = t(active ? 'admin.domains.done.activated' : 'admin.domains.done.deactivated', { domain: domain.domain });
    error.value = null;
  } catch (err) {
    error.value = errorText(err);
    status.value = null;
    await load();
  } finally {
    busyId.value = null;
  }
}
</script>

<template>
  <section class="domains">
    <h1>{{ t('admin.domains.title') }}</h1>
    <p class="intro">{{ t('admin.domains.intro') }}</p>

    <form class="add" novalidate @submit.prevent="add">
      <div class="field">
        <label :for="`${id}-domain`">{{ t('admin.domains.add.label') }}</label>
        <InputText
          :id="`${id}-domain`"
          v-model="newDomain"
          :placeholder="t('admin.domains.add.placeholder')"
          :invalid="!!addError"
          :aria-invalid="addError ? true : undefined"
          :aria-describedby="addError ? `${id}-domain-error` : `${id}-domain-hint`"
          autocomplete="off"
          spellcheck="false"
        />
        <small v-if="addError" :id="`${id}-domain-error`" class="error">{{ addError }}</small>
        <small v-else :id="`${id}-domain-hint`" class="hint">{{ t('admin.domains.add.hint') }}</small>
      </div>
      <Button type="submit" :label="t('admin.domains.add.submit')" :loading="adding" />
    </form>

    <div aria-live="polite">
      <Message v-if="status" severity="success" :closable="false">{{ status }}</Message>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>

    <DataTable :value="domains" :loading="loading" data-key="id" size="small" striped-rows>
      <template #empty>{{ t('admin.domains.empty') }}</template>
      <Column :header="t('admin.domains.columns.domain')">
        <template #body="{ data: d }">
          <span class="domain">@{{ d.domain }}</span>
        </template>
      </Column>
      <Column :header="t('admin.domains.columns.users')">
        <template #body="{ data: d }">{{ d.users }}</template>
      </Column>
      <Column :header="t('admin.domains.columns.createdAt')">
        <template #body="{ data: d }">
          <time :datetime="d.createdAt">{{ dateFormat.format(new Date(d.createdAt)) }}</time>
        </template>
      </Column>
      <Column :header="t('admin.domains.columns.active')">
        <template #body="{ data: d }">
          <div class="toggle">
            <ToggleSwitch
              :model-value="d.active"
              :input-id="`${id}-active-${d.id}`"
              :disabled="busyId === d.id"
              @update:model-value="(v: boolean) => toggle(d, v)"
            />
            <label :for="`${id}-active-${d.id}`" class="toggle-label">
              <span class="sr-only">@{{ d.domain }}: </span>{{ d.active ? t('admin.domains.active') : t('admin.domains.inactive') }}
            </label>
          </div>
        </template>
      </Column>
    </DataTable>
  </section>
</template>

<style scoped>
.domains {
  padding: 1.5rem 1rem;
  max-width: 56rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
h1 {
  margin: 0;
  font-size: var(--nido-fs-xl);
}
.intro {
  margin: 0;
  color: var(--p-text-muted-color);
}
.add {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-start;
}
.add :deep(.p-button) {
  margin-top: 1.6rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  flex: 1 1 16rem;
}
label {
  font-weight: 600;
  font-size: var(--nido-fs-sm);
}
.hint {
  color: var(--p-text-muted-color);
}
.error {
  color: var(--nido-danger-text);
}
.domain {
  font-weight: 600;
}
.toggle {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.toggle-label {
  font-weight: 400;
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
