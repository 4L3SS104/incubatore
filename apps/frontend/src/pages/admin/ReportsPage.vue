<script setup lang="ts">
// AD6 · Segnalazioni (RF-16): coda a sinistra (una riga per contenuto, con quante segnalazioni ha),
// dettaglio a destra (anteprima, autore, segnalazioni) con le azioni. Stile delle card della dashboard (frame Figma D3).
import Button from 'primevue/button';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  REPORT_STATUSES,
  REPORT_TARGETS,
  archiveReport,
  getReport,
  hideReported,
  listReports,
  reportErrorKey,
  restoreReported,
  suspendReportedAuthor,
  type QueueItem,
  type ReportDetail,
  type ReportStatus,
  type ReportTarget,
} from '@/api/reports';
import ReasonDialog from '@/components/ReasonDialog.vue';
import { formatDateTime, relativeTime } from '@/utils/relative-time';
import { availableActions, targetLink } from './report-format';

const { t } = useI18n();

// ─── Coda ───

const status = ref<ReportStatus>('APERTA');
const targetType = ref<ReportTarget | null>(null);
const queue = ref<QueueItem[] | null>(null);
const queueError = ref<string | null>(null);

const statusOptions = computed(() => REPORT_STATUSES.map((value) => ({ value, label: t(`reports.admin.statuses.${value}`) })));
const typeOptions = computed(() => [
  { value: null, label: t('reports.admin.allTypes') },
  ...REPORT_TARGETS.map((value) => ({ value, label: t(`reports.admin.types.${value}`) })),
]);

async function loadQueue() {
  queueError.value = null;
  try {
    queue.value = await listReports({ status: status.value, targetType: targetType.value ?? undefined });
  } catch (err) {
    queueError.value = t(reportErrorKey(err));
  }
}
// ─── Dettaglio ───

const selectedId = ref<string | null>(null);
const detail = ref<ReportDetail | null>(null);
const detailError = ref<string | null>(null);
const detailPanel = ref<HTMLElement | null>(null);
const done = ref('');

// Cambiando filtro si ricarica la coda e si chiude il dettaglio. Dopo le dichiarazioni qui sopra:
// con `immediate` il watch parte subito e una `const` non si può usare prima di essere dichiarata.
watch(
  [status, targetType],
  () => {
    selectedId.value = null;
    detail.value = null;
    void loadQueue();
  },
  { immediate: true },
);

async function select(item: QueueItem) {
  selectedId.value = item.latestReportId;
  detail.value = null;
  detailError.value = null;
  done.value = '';
  try {
    detail.value = await getReport(item.latestReportId);
    // Su mobile il dettaglio è sotto la lista: lo si porta in vista.
    await nextTick();
    detailPanel.value?.focus();
  } catch (err) {
    detailError.value = t(reportErrorKey(err));
  }
}

const actions = computed(() => (detail.value ? availableActions(detail.value) : null));
const link = computed(() => (detail.value ? targetLink(detail.value) : null));

// ─── Azioni (motivo con ReasonDialog; facoltativo solo per Archivia) ───

type Action = 'archive' | 'hide' | 'suspend' | 'restore';
const action = ref<Action | null>(null);
const dialogOpen = computed({
  get: () => action.value !== null,
  set: (open: boolean) => {
    if (!open) action.value = null;
  },
});
const busy = ref(false);
const actionError = ref<string | null>(null);
const targetName = computed(() => (detail.value ? t(`reports.targets.${detail.value.targetType}`) : ''));

function start(a: Action) {
  actionError.value = null;
  action.value = a;
}

async function confirm(reason: string | undefined) {
  const id = selectedId.value;
  const a = action.value;
  if (!id || !a || (a !== 'archive' && !reason)) return;
  busy.value = true;
  actionError.value = null;
  try {
    if (a === 'archive') await archiveReport(id, reason);
    else if (a === 'hide') await hideReported(id, reason!);
    else if (a === 'suspend') await suspendReportedAuthor(id, reason!);
    else await restoreReported(id, reason!);
    action.value = null;
    await loadQueue();
    detail.value = await getReport(id);
    done.value = t(`reports.admin.done.${a}`);
  } catch (err) {
    actionError.value = t(reportErrorKey(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="reports">
    <h1>{{ t('reports.admin.title') }}</h1>

    <div class="filters">
      <SelectButton
        v-model="status"
        :options="statusOptions"
        option-label="label"
        option-value="value"
        :allow-empty="false"
        :aria-label="t('reports.admin.statusLabel')"
      />
      <Select
        v-model="targetType"
        :options="typeOptions"
        option-label="label"
        option-value="value"
        :aria-label="t('reports.admin.typeLabel')"
        :placeholder="t('reports.admin.allTypes')"
        class="type"
      />
    </div>

    <div class="layout">
      <!-- Coda -->
      <div class="queue">
        <Message v-if="queueError" severity="error" :closable="false">{{ queueError }}</Message>
        <ProgressSpinner v-else-if="!queue" style="width: 2rem; height: 2rem" :aria-label="t('projects.loading')" />
        <p v-else-if="!queue.length" class="muted empty">{{ t('reports.admin.empty') }}</p>
        <ul v-else class="items" :aria-label="t('reports.admin.queueLabel')">
          <li v-for="item in queue" :key="`${item.targetType}-${item.targetId}`">
            <button
              type="button"
              class="item"
              :class="{ selected: selectedId === item.latestReportId }"
              :aria-current="selectedId === item.latestReportId ? 'true' : undefined"
              @click="select(item)"
            >
              <span class="item-head">
                <span class="type-tag">{{ t(`reports.admin.types.${item.targetType}`) }}</span>
                <span class="count">{{ t('reports.admin.count', item.count) }}</span>
              </span>
              <span class="label">{{ item.label }}</span>
              <span class="item-foot">
                {{ t(`reports.reasons.${item.latestReason}`) }} · {{ relativeTime(item.latestAt) }}
                <span v-if="item.hidden" class="hidden-tag">{{ t('reports.admin.hidden') }}</span>
              </span>
            </button>
          </li>
        </ul>
      </div>

      <!-- Dettaglio -->
      <div ref="detailPanel" class="detail" tabindex="-1" :aria-label="t('reports.admin.detailLabel')">
        <div aria-live="polite">
          <Message v-if="done" severity="success" :closable="false">{{ done }}</Message>
        </div>
        <p v-if="!selectedId" class="muted">{{ t('reports.admin.select') }}</p>
        <Message v-else-if="detailError" severity="error" :closable="false">{{ detailError }}</Message>
        <ProgressSpinner v-else-if="!detail" style="width: 2rem; height: 2rem" :aria-label="t('projects.loading')" />

        <template v-else>
          <header class="detail-head">
            <div>
              <span class="type-tag">{{ t(`reports.admin.types.${detail.targetType}`) }}</span>
              <span v-if="detail.hidden" class="hidden-tag">{{ t('reports.admin.hidden') }}</span>
              <h2>{{ detail.preview.title }}</h2>
              <p class="muted">
                {{ t('reports.admin.author') }}: {{ detail.author.name }}
                <template v-if="detail.author.status !== 'ATTIVO'"> · {{ t('reports.admin.authorStatus', { status: t(`reports.admin.accountStatus.${detail.author.status}`) }) }}</template>
              </p>
            </div>
            <RouterLink v-if="link" :to="link" class="open-link">{{ t('reports.admin.open') }}</RouterLink>
          </header>

          <!-- Anteprima -->
          <div v-if="detail.preview.messages.length" class="messages">
            <p class="muted small">{{ t('reports.admin.messagesNote') }}</p>
            <ol>
              <li v-for="m in detail.preview.messages" :key="m.id" :class="{ reported: m.reported }">
                <span class="sender">{{ m.sender }} · {{ formatDateTime(m.createdAt) }}</span>
                <span class="body">{{ m.body ?? t('reports.admin.deletedMessage') }}</span>
                <span v-if="m.attachments.length" class="small">{{ t('reports.admin.attachments', { names: m.attachments.join(', ') }) }}</span>
                <span v-if="m.reported" class="reported-tag">{{ t('reports.admin.reportedMessage') }}</span>
              </li>
            </ol>
          </div>
          <div v-else class="preview">
            <img v-if="detail.preview.imageUrl" :src="detail.preview.imageUrl" alt="">
            <p v-if="detail.preview.text" class="text">{{ detail.preview.text }}</p>
          </div>

          <!-- Azioni -->
          <div v-if="actions" class="actions">
            <Button v-if="actions.hide" :label="t(detail.targetType === 'PROFILO' ? 'reports.admin.actions.hideProfile' : 'reports.admin.actions.hide')" severity="danger" @click="start('hide')" />
            <Button v-if="actions.suspend" :label="t('reports.admin.actions.suspend')" severity="danger" outlined @click="start('suspend')" />
            <Button v-if="actions.restore" :label="t('reports.admin.actions.restore')" severity="secondary" outlined @click="start('restore')" />
            <Button v-if="actions.archive" :label="t('reports.admin.actions.archive')" severity="secondary" text @click="start('archive')" />
          </div>

          <!-- Segnalazioni ricevute -->
          <h3>{{ t('reports.admin.reportsTitle', detail.reports.length) }}</h3>
          <ul class="entries">
            <li v-for="r in detail.reports" :key="r.id">
              <span class="entry-head">
                <strong>{{ t(`reports.reasons.${r.reason}`) }}</strong>
                <span class="status">{{ t(`reports.admin.statusOne.${r.status}`) }}</span>
              </span>
              <span v-if="r.details" class="details">«{{ r.details }}»</span>
              <span class="muted small">{{ t('reports.admin.reportedBy', { name: r.reporter.name, date: formatDateTime(r.createdAt) }) }}</span>
            </li>
          </ul>
        </template>
      </div>
    </div>

    <ReasonDialog
      v-model:visible="dialogOpen"
      :title="action ? t(`reports.admin.dialogs.${action}.title`, { target: targetName }) : ''"
      :description="action ? t(`reports.admin.dialogs.${action}.description`, { name: detail?.author.name ?? '' }) : ''"
      :confirm-label="action ? t(`reports.admin.dialogs.${action}.confirm`) : ''"
      :required="action !== 'archive'"
      :danger="action === 'hide' || action === 'suspend'"
      :error="actionError"
      :loading="busy"
      @confirm="confirm"
    />
  </section>
</template>

<style scoped>
.reports {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--nido-text);
}
h1 {
  margin: 0;
  font-size: var(--nido-fs-xl);
  font-weight: 700;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}
.type {
  min-width: 12rem;
}
/* Su mobile i quattro stati non stanno in una riga: scorrono, come il menu admin. */
.filters :deep(.p-selectbutton) {
  max-width: 100%;
  overflow-x: auto;
}
.filters :deep(.p-togglebutton) {
  flex: none;
  white-space: nowrap;
}
.layout {
  display: grid;
  grid-template-columns: minmax(16rem, 22rem) 1fr;
  gap: 16px;
  align-items: start;
}
.queue,
.detail {
  padding: 16px;
  border: 1px solid var(--nido-border);
  border-radius: var(--nido-radius-card);
  background: var(--nido-surface);
}
.detail:focus {
  outline: none;
}
.items,
.entries,
.messages ol {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--nido-border);
  border-radius: 14px;
  background: var(--nido-surface);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.item:hover {
  background: var(--nido-bg);
}
.item.selected {
  border-color: var(--nido-accent);
  background: var(--nido-accent-soft);
}
.item:focus-visible,
.open-link:focus-visible {
  outline: 2px solid var(--nido-accent);
  outline-offset: 2px;
}
.item-head,
.entry-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.label {
  font-weight: 600;
}
.item-foot,
.muted {
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-sm);
}
.type-tag,
.hidden-tag,
.reported-tag,
.count,
.status {
  display: inline-block;
  padding: 2px 8px;
  border-radius: var(--nido-radius-pill);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
}
.type-tag {
  background: var(--nido-violet-soft);
  color: var(--nido-violet-text);
}
.count {
  background: var(--nido-accent-soft);
  color: var(--nido-accent);
}
.hidden-tag,
.status {
  margin-left: 4px;
  background: var(--nido-neutral-soft);
  color: var(--nido-text-muted);
}
.reported-tag {
  align-self: flex-start;
  background: var(--nido-danger-soft);
  color: var(--nido-danger-text);
}
.detail {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.detail-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
h2 {
  margin: 6px 0 2px;
  font-size: var(--nido-fs-lg);
}
h3 {
  margin: 0;
  font-size: var(--nido-fs-md);
}
.open-link {
  align-self: flex-start;
  color: var(--nido-accent);
  font-weight: 600;
  white-space: nowrap;
}
.preview {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.preview img {
  width: 120px;
  height: 90px;
  border-radius: 12px;
  object-fit: cover;
}
.text {
  margin: 0;
  white-space: pre-line;
}
.messages li {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--nido-bg);
}
.messages li.reported {
  border: 1px solid var(--nido-danger-border);
  background: var(--nido-danger-soft);
}
.sender,
.small {
  font-size: var(--nido-fs-xs);
  color: var(--nido-text-muted);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.entries li {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 0;
  border-top: 1px solid var(--nido-border);
}
.details {
  font-style: italic;
}
.empty {
  margin: 0;
}
@media (max-width: 64rem) {
  .layout {
    grid-template-columns: 1fr;
  }
}
</style>
