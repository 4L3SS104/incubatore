<script setup lang="ts">
/**
 * AD3 · Gestione utenti (RF-03): tutti gli utenti con filtri e paginazione lato server;
 * crea un account, cambia ruolo, sospendi (motivazione) / riattiva, link per la password (RF-04), elimina, apri profilo.
 * Il proprio account e l'ultimo admin attivo hanno i pulsanti disattivati con la spiegazione
 * (le regole vere le controlla il backend).
 */
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable, { type DataTablePageEvent } from 'primevue/datatable';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import { computed, onMounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  ACCOUNT_STATUSES,
  type AccountStatus,
  type AdminUser,
  changeUserRole,
  type CreatedAccount,
  createPasswordLink,
  deleteUser,
  listAdminUsers,
  type PasswordLink,
  reactivateUser,
  suspendUser,
  USER_ROLES,
  type UserRole,
} from '@/api/admin';
import { ApiError } from '@/api/client';
import CreateUserDialog from '@/components/admin/CreateUserDialog.vue';
import PasswordLinkDialog from '@/components/admin/PasswordLinkDialog.vue';
import ReasonDialog from '@/components/ReasonDialog.vue';
import { useAuthStore } from '@/stores/auth';

const PAGE_SIZE = 20;

const { t, te } = useI18n();
const auth = useAuthStore();
const id = useId();
const dateFormat = new Intl.DateTimeFormat('it-IT', { dateStyle: 'short' });

const users = ref<AdminUser[]>([]);
const total = ref(0);
const activeAdmins = ref(0);
const page = ref(1);
const loading = ref(true);
const status = ref<string | null>(null);
const error = ref<string | null>(null);

const role = ref<UserRole | null>(null);
const accountStatus = ref<AccountStatus | null>(null);
const q = ref('');

const roleOptions = computed(() => USER_ROLES.map((r) => ({ value: r, label: t(`admin.users.roles.${r}`) })));
const statusOptions = computed(() => ACCOUNT_STATUSES.map((s) => ({ value: s, label: t(`admin.users.statuses.${s}`) })));

const STATUS_SEVERITY: Record<AccountStatus, string> = {
  ATTIVO: 'success',
  IN_ATTESA: 'warn',
  SOSPESO: 'danger',
  RIFIUTATO: 'secondary',
  ELIMINATO: 'secondary',
};

onMounted(load);

let requestId = 0;
async function load() {
  const current = ++requestId;
  loading.value = true;
  try {
    const result = await listAdminUsers({
      page: page.value,
      pageSize: PAGE_SIZE,
      role: role.value,
      status: accountStatus.value,
      q: q.value.trim(),
    });
    if (current !== requestId) return; // è partita una ricerca più nuova
    users.value = result.items;
    total.value = result.total;
    activeAdmins.value = result.activeAdmins;
    error.value = null;
  } catch {
    if (current === requestId) error.value = t('admin.errors.loadFailed');
  } finally {
    if (current === requestId) loading.value = false;
  }
}

// Filtri: si torna alla prima pagina. Il testo aspetta che si smetta di scrivere.
let typing: ReturnType<typeof setTimeout> | undefined;
watch([role, accountStatus], () => {
  page.value = 1;
  void load();
});
watch(q, () => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    page.value = 1;
    void load();
  }, 300);
});

function onPage(event: DataTablePageEvent) {
  page.value = event.page + 1;
  void load();
}

const fullName = (u: AdminUser) => `${u.firstName} ${u.lastName}`;
const isMe = (u: AdminUser) => u.id === auth.user?.id;
const isLastAdmin = (u: AdminUser) => u.role === 'ADMIN' && u.status === 'ATTIVO' && activeAdmins.value <= 1;

/** Perché le azioni sono disattivate, o null se si possono fare. */
function lockedReason(u: AdminUser): string | null {
  if (isMe(u)) return t('admin.users.locked.self');
  if (isLastAdmin(u)) return t('admin.users.locked.lastAdmin');
  return null;
}

function errorText(err: unknown): string {
  const key = err instanceof ApiError ? `admin.errors.${err.code}` : '';
  return key && te(key) ? t(key) : t('admin.errors.generic');
}

function replace(updated: AdminUser) {
  users.value = users.value.map((u) => (u.id === updated.id ? updated : u));
}

// ─── Cambia ruolo ───
const roleTarget = ref<AdminUser | null>(null);
const newRole = ref<UserRole>('STUDENTE');
const roleBusy = ref(false);
const roleError = ref<string | null>(null);
const roleVisible = computed({
  get: () => roleTarget.value !== null,
  set: (open: boolean) => {
    if (!open) roleTarget.value = null;
  },
});

function openRole(u: AdminUser) {
  roleTarget.value = u;
  newRole.value = u.role;
  roleError.value = null;
}

async function confirmRole() {
  const target = roleTarget.value;
  if (!target) return;
  if (newRole.value === target.role) {
    roleTarget.value = null;
    return;
  }
  roleBusy.value = true;
  try {
    const updated = await changeUserRole(target.id, newRole.value);
    roleTarget.value = null;
    status.value = t('admin.users.done.role', { name: fullName(target), role: t(`admin.users.roles.${updated.role}`) });
    error.value = null;
    await load(); // il numero di admin attivi può essere cambiato
  } catch (err) {
    roleError.value = errorText(err);
  } finally {
    roleBusy.value = false;
  }
}

// ─── Sospendi / riattiva ───
const suspending = ref<AdminUser | null>(null);
const suspendBusy = ref(false);
const suspendError = ref<string | null>(null);
const suspendVisible = computed({
  get: () => suspending.value !== null,
  set: (open: boolean) => {
    if (!open) suspending.value = null;
  },
});

function openSuspend(u: AdminUser) {
  suspending.value = u;
  suspendError.value = null;
}

async function confirmSuspend(reason: string | undefined) {
  const target = suspending.value;
  if (!target || !reason) return;
  suspendBusy.value = true;
  try {
    const updated = await suspendUser(target.id, reason);
    replace(updated);
    suspending.value = null;
    status.value = t('admin.users.done.suspended', { name: fullName(target) });
    error.value = null;
    if (target.role === 'ADMIN') await load();
  } catch (err) {
    suspendError.value = errorText(err);
  } finally {
    suspendBusy.value = false;
  }
}

// ─── Crea account e link per la password ───
const creating = ref(false);
const passwordLink = ref<PasswordLink | null>(null);
const linkName = ref('');

async function onCreated(account: CreatedAccount) {
  linkName.value = fullName(account.user);
  passwordLink.value = account.passwordLink;
  status.value = t('admin.users.done.created', { name: linkName.value });
  error.value = null;
  page.value = 1;
  await load();
}

async function newPasswordLink(u: AdminUser) {
  busyId.value = u.id;
  try {
    passwordLink.value = await createPasswordLink(u.id);
    linkName.value = fullName(u);
    error.value = null;
  } catch (err) {
    error.value = errorText(err);
    status.value = null;
  } finally {
    busyId.value = null;
  }
}

// ─── Elimina ───
const deleting = ref<AdminUser | null>(null);
const deleteBusy = ref(false);
const deleteError = ref<string | null>(null);
const deleteVisible = computed({
  get: () => deleting.value !== null,
  set: (open: boolean) => {
    if (!open) deleting.value = null;
  },
});

function openDelete(u: AdminUser) {
  deleting.value = u;
  deleteError.value = null;
}

async function confirmDelete(reason: string | undefined) {
  const target = deleting.value;
  if (!target || !reason) return;
  deleteBusy.value = true;
  try {
    await deleteUser(target.id, reason);
    deleting.value = null;
    status.value = t('admin.users.done.deleted', { name: fullName(target) });
    error.value = null;
    await load();
  } catch (err) {
    deleteError.value = errorText(err);
  } finally {
    deleteBusy.value = false;
  }
}

const busyId = ref<string | null>(null);
async function reactivate(u: AdminUser) {
  busyId.value = u.id;
  try {
    replace(await reactivateUser(u.id));
    status.value = t('admin.users.done.reactivated', { name: fullName(u) });
    error.value = null;
    if (u.role === 'ADMIN') await load();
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
  <section class="users">
    <div class="title-row">
      <h1>{{ t('admin.users.title') }}</h1>
      <Button :label="t('admin.users.actions.create')" @click="creating = true" />
    </div>

    <form class="filters" role="search" @submit.prevent="load">
      <div class="field search">
        <label :for="`${id}-q`">{{ t('admin.users.filters.q') }}</label>
        <InputText :id="`${id}-q`" v-model="q" type="search" :placeholder="t('admin.users.filters.qPlaceholder')" />
      </div>
      <div class="field">
        <label :id="`${id}-role-label`" :for="`${id}-role`">{{ t('admin.users.filters.role') }}</label>
        <Select
          v-model="role"
          :input-id="`${id}-role`"
          :aria-labelledby="`${id}-role-label`"
          :options="roleOptions"
          option-label="label"
          option-value="value"
          show-clear
          :placeholder="t('admin.users.filters.all')"
        />
      </div>
      <div class="field">
        <label :id="`${id}-status-label`" :for="`${id}-status`">{{ t('admin.users.filters.status') }}</label>
        <Select
          v-model="accountStatus"
          :input-id="`${id}-status`"
          :aria-labelledby="`${id}-status-label`"
          :options="statusOptions"
          option-label="label"
          option-value="value"
          show-clear
          :placeholder="t('admin.users.filters.all')"
        />
      </div>
    </form>

    <div aria-live="polite">
      <Message v-if="status" severity="success" :closable="false">{{ status }}</Message>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <p class="sr-only">{{ loading ? '' : t('admin.users.count', { count: total }, total) }}</p>
    </div>

    <DataTable
      class="users-table"
      :value="users"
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
      <template #empty>{{ t('admin.users.empty') }}</template>
      <Column :header="t('admin.users.columns.user')" :pt="{ bodyCell: { 'data-label': t('admin.users.columns.user') } }">
        <template #body="{ data: u }">
          <div class="who">
            <span class="name">{{ fullName(u) }}<span v-if="isMe(u)" class="me"> {{ t('admin.users.you') }}</span></span>
            <span class="email">{{ u.email }}</span>
          </div>
        </template>
      </Column>
      <Column :header="t('admin.users.columns.role')" :pt="{ bodyCell: { 'data-label': t('admin.users.columns.role') } }">
        <template #body="{ data: u }">
          <Tag :value="t(`admin.users.roles.${u.role}`)" severity="secondary" :class="`role-tag role-${u.role.toLowerCase()}`" />
        </template>
      </Column>
      <Column :header="t('admin.users.columns.status')" :pt="{ bodyCell: { 'data-label': t('admin.users.columns.status') } }">
        <template #body="{ data: u }">
          <div class="status-cell">
            <Tag :value="t(`admin.users.statuses.${u.status}`)" :severity="STATUS_SEVERITY[u.status as AccountStatus]" />
            <small v-if="u.statusReason && (u.status === 'SOSPESO' || u.status === 'RIFIUTATO')" class="reason">
              {{ u.statusReason }}
            </small>
          </div>
        </template>
      </Column>
      <Column :header="t('admin.users.columns.createdAt')" :pt="{ bodyCell: { 'data-label': t('admin.users.columns.createdAt') } }">
        <template #body="{ data: u }">
          <time :datetime="u.createdAt">{{ dateFormat.format(new Date(u.createdAt)) }}</time>
        </template>
      </Column>
      <Column :header="t('admin.users.columns.actions')" :pt="{ bodyCell: { 'data-label': t('admin.users.columns.actions') } }">
        <template #body="{ data: u }">
          <div v-if="u.status !== 'ELIMINATO'" class="actions">
            <Button
              :label="t('admin.users.actions.role')"
              size="small"
              severity="secondary"
              outlined
              :disabled="!!lockedReason(u)"
              :aria-label="t('admin.users.actions.roleFor', { name: fullName(u) })"
              :aria-describedby="lockedReason(u) ? `${id}-locked-${u.id}` : undefined"
              @click="openRole(u)"
            />
            <Button
              v-if="u.status === 'SOSPESO'"
              :label="t('admin.users.actions.reactivate')"
              size="small"
              severity="success"
              outlined
              :loading="busyId === u.id"
              :disabled="isMe(u)"
              :aria-label="t('admin.users.actions.reactivateFor', { name: fullName(u) })"
              @click="reactivate(u)"
            />
            <Button
              v-else-if="u.status === 'ATTIVO'"
              :label="t('admin.users.actions.suspend')"
              size="small"
              severity="danger"
              outlined
              :disabled="!!lockedReason(u)"
              :aria-label="t('admin.users.actions.suspendFor', { name: fullName(u) })"
              :aria-describedby="lockedReason(u) ? `${id}-locked-${u.id}` : undefined"
              @click="openSuspend(u)"
            />
            <Button
              v-if="u.status === 'ATTIVO' && !isMe(u)"
              :label="t('admin.users.actions.link')"
              size="small"
              severity="secondary"
              outlined
              :loading="busyId === u.id"
              :aria-label="t('admin.users.actions.linkFor', { name: fullName(u) })"
              @click="newPasswordLink(u)"
            />
            <Button
              :label="t('admin.users.actions.delete')"
              size="small"
              severity="danger"
              text
              :disabled="!!lockedReason(u)"
              :aria-label="t('admin.users.actions.deleteFor', { name: fullName(u) })"
              :aria-describedby="lockedReason(u) ? `${id}-locked-${u.id}` : undefined"
              @click="openDelete(u)"
            />
            <RouterLink
              :to="{ name: 'user-profile', params: { id: u.id } }"
              class="profile-link"
              :aria-label="t('admin.users.actions.profileFor', { name: fullName(u) })"
            >
              {{ t('admin.users.actions.profile') }}
            </RouterLink>
          </div>
          <small v-if="lockedReason(u)" :id="`${id}-locked-${u.id}`" class="locked">{{ lockedReason(u) }}</small>
        </template>
      </Column>
    </DataTable>

    <Dialog v-model:visible="roleVisible" modal :header="t('admin.users.roleDialog.title')" :style="{ width: 'min(28rem, 95vw)' }">
      <form v-if="roleTarget" class="role-form" @submit.prevent="confirmRole">
        <p class="dialog-text">{{ t('admin.users.roleDialog.text', { name: fullName(roleTarget) }) }}</p>
        <div class="field">
          <label :id="`${id}-new-role-label`" :for="`${id}-new-role`">{{ t('admin.users.roleDialog.label') }}</label>
          <Select
            v-model="newRole" :input-id="`${id}-new-role`"
            :aria-labelledby="`${id}-new-role-label`" :options="roleOptions" option-label="label" option-value="value"
          />
        </div>
        <Message v-if="newRole === 'ADMIN' && roleTarget.role !== 'ADMIN'" severity="warn" :closable="false">
          {{ t('admin.users.roleDialog.toAdmin') }}
        </Message>
        <Message v-else-if="newRole === 'DOCENTE' || newRole === 'STUDENTE'" severity="secondary" :closable="false">
          {{ t('admin.users.roleDialog.samePermissions') }}
        </Message>
        <div aria-live="polite">
          <Message v-if="roleError" severity="error" :closable="false">{{ roleError }}</Message>
        </div>
        <div class="dialog-actions">
          <Button :label="t('reasonDialog.cancel')" severity="secondary" text @click="roleTarget = null" />
          <Button type="submit" :label="t('admin.users.roleDialog.confirm')" :loading="roleBusy" :disabled="newRole === roleTarget.role" />
        </div>
      </form>
    </Dialog>

    <ReasonDialog
      v-model:visible="suspendVisible"
      :title="t('admin.users.suspendDialog.title', { name: suspending ? fullName(suspending) : '' })"
      :description="t('admin.users.suspendDialog.text')"
      :confirm-label="t('admin.users.suspendDialog.confirm')"
      required
      :loading="suspendBusy"
      :error="suspendError"
      @confirm="confirmSuspend"
    />
    <ReasonDialog
      v-model:visible="deleteVisible"
      :title="t('admin.users.deleteDialog.title', { name: deleting ? fullName(deleting) : '' })"
      :description="t('admin.users.deleteDialog.text')"
      :confirm-label="t('admin.users.deleteDialog.confirm')"
      required
      :loading="deleteBusy"
      :error="deleteError"
      @confirm="confirmDelete"
    />
    <CreateUserDialog v-model:visible="creating" @created="onCreated" />
    <PasswordLinkDialog :link="passwordLink" :name="linkName" @close="passwordLink = null" />
  </section>
</template>

<style scoped>
.users {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
h1 {
  margin: 0;
  font-size: var(--nido-fs-xl);
}
.title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-end;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 11rem;
}
.field.search {
  flex: 1 1 16rem;
}
label {
  font-weight: 600;
  font-size: var(--nido-fs-sm);
}
.who {
  display: flex;
  flex-direction: column;
}
.name {
  font-weight: 600;
}
.me {
  margin-left: 0.3em;
  font-weight: 400;
  color: var(--p-text-muted-color);
}
.email,
.reason,
.locked {
  color: var(--p-text-muted-color);
  font-size: var(--nido-fs-sm);
  overflow-wrap: anywhere;
}
.status-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}
.profile-link {
  font-size: var(--nido-fs-sm);
}
.locked {
  display: block;
  margin-top: 0.25rem;
}
.role-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.dialog-text {
  margin: 0;
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
/* Mobile: niente intestazioni, ogni utente è una scheda con l'etichetta accanto al valore. */
@media (max-width: 47.99rem) {
  .users-table :deep(thead) {
    display: none;
  }
  .users-table :deep(tbody tr) {
    display: grid;
    gap: 0.35rem;
    padding: 0.75rem 0.25rem;
    border-bottom: 1px solid var(--p-content-border-color);
  }
  .users-table :deep(tbody td) {
    display: flex;
    gap: 0.75rem;
    border: none;
    padding: 0;
  }
  .users-table :deep(tbody td[data-label])::before {
    content: attr(data-label);
    flex: 0 0 6.5rem;
    font-weight: 600;
    color: var(--p-text-muted-color);
    font-size: var(--nido-fs-sm);
  }
  .users-table :deep(tbody td:first-child)::before {
    display: none;
  }
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
/* Ruoli con i colori del design: Docente viola (come il tag Docente), Admin corallo, Studente neutro. */
.role-tag.role-docente {
  background: var(--nido-violet-soft);
  color: var(--nido-violet-text);
}
.role-tag.role-admin {
  background: var(--nido-accent-soft);
  color: var(--nido-accent-text);
}
</style>
