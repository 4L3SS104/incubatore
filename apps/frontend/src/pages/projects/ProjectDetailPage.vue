<script setup lang="ts">
// U3 · Dettaglio progetto (RF-08, RF-09, RF-10): intestazione, schede Panoramica · Team · Candidature · Storico,
// azioni del proprietario, Candidati / Ritira. Uscita e gestione membri (RF-12), Segnala e moderazione (RF-16) si aggiungono qui.
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Menu from 'primevue/menu';
import Select from 'primevue/select';
import Message from 'primevue/message';
import ProgressBar from 'primevue/progressbar';
import ProgressSpinner from 'primevue/progressspinner';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import Tag from 'primevue/tag';
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { ApiError } from '@/api/client';
import {
  changeProjectStatus,
  deleteProject,
  getProject,
  getProjectLog,
  nextStatuses,
  projectErrorKey,
  type ProjectDetail,
  type ProjectLogEntry,
  type ProjectStatus,
} from '@/api/projects';
import {
  acceptApplication,
  getProjectRequests,
  type Application,
  type Invitation,
  rejectApplication,
  requestErrorKey,
  withdrawApplication,
  withdrawInvitation,
} from '@/api/requests';
import ManageRoleDialog from '@/components/projects/ManageRoleDialog.vue';
import ApplicationCard from '@/components/requests/ApplicationCard.vue';
import ApplyDialog from '@/components/requests/ApplyDialog.vue';
import RespondDialog from '@/components/requests/RespondDialog.vue';
import { useRespond } from '@/components/requests/use-respond';
import TeamPanel from '@/components/projects/TeamPanel.vue';
import ReasonDialog from '@/components/ReasonDialog.vue';
import ReportButton from '@/components/ReportButton.vue';
import StatusTag from '@/components/StatusTag.vue';
import UserChip from '@/components/UserChip.vue';
import { formatDate, formatDateTime, relativeTime } from '@/utils/relative-time';
import { memberErrorKey, transferOwnership } from '@/api/members';
import { transferCandidates } from './team-actions';
import { logEntryText } from './log-format';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const project = ref<ProjectDetail | null>(null);
const loading = ref(true);
const notFound = ref(false);
const loadError = ref<string | null>(null);
const actionError = ref<string | null>(null);
const actionDone = ref<string | null>(null);
const busy = ref(false);
const tab = ref('overview');

const p = computed(() => project.value!);
const can = computed(() => project.value?.permissions);
const showManage = computed(() => can.value && (can.value.canEdit || can.value.canChangeStatus || can.value.canDelete));

async function load(id: string) {
  loading.value = true;
  notFound.value = false;
  loadError.value = null;
  log.value = null;
  requests.value = null;
  try {
    project.value = await getProject(id);
    tab.value = 'overview';
    await focusRequestedRole();
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound.value = true;
    else loadError.value = t(projectErrorKey(err));
  } finally {
    loading.value = false;
  }
}

/** Arrivando da "Candidati" nel feed (`?ruolo=<id>`) si va dritti al ruolo. */
async function focusRequestedRole() {
  const roleId = route.query.ruolo;
  if (typeof roleId !== 'string') return;
  await nextTick();
  const el = document.getElementById(`role-${roleId}`);
  el?.scrollIntoView({ block: 'center' });
  el?.focus();
}

// ─── Storico (caricato quando si apre la scheda) ───
const log = ref<ProjectLogEntry[] | null>(null);
const logError = ref<string | null>(null);
watch(tab, async (value) => {
  if (value !== 'log' || log.value || !project.value) return;
  try {
    log.value = await getProjectLog(project.value.id);
    logError.value = null;
  } catch (err) {
    logError.value = t(projectErrorKey(err));
  }
});

// ─── Cambio di stato ───
const statusMenu = ref<InstanceType<typeof Menu> | null>(null);
const statusItems = computed(() =>
  project.value
    ? nextStatuses(project.value.status).map((status) => ({
        label: t('projects.detail.manage.toStatus', { status: t(`projectStatus.${status}`) }),
        command: () => requestStatus(status),
      }))
    : [],
);
const confirmConclude = ref(false);

function requestStatus(status: ProjectStatus) {
  if (status === 'CONCLUSO') confirmConclude.value = true;
  else void setStatus(status);
}

async function setStatus(status: ProjectStatus) {
  busy.value = true;
  actionError.value = actionDone.value = null;
  try {
    project.value = await changeProjectStatus(p.value.id, status);
    log.value = null;
    actionDone.value = t('projects.detail.statusChanged', { status: t(`projectStatus.${status}`) });
    confirmConclude.value = false;
  } catch (err) {
    actionError.value = t(projectErrorKey(err));
  } finally {
    busy.value = false;
  }
}

// ─── Eliminazione ───
const deleting = ref(false);
const deleteError = ref<string | null>(null);
async function confirmDelete(reason: string | undefined) {
  if (!reason) return;
  busy.value = true;
  deleteError.value = null;
  try {
    await deleteProject(p.value.id, reason);
    deleting.value = false;
    await router.push({ name: 'home' });
  } catch (err) {
    deleteError.value = t(projectErrorKey(err));
  } finally {
    busy.value = false;
  }
}

// ─── Team (RF-12) ───
/** Dopo un'azione sul team: permessi, membri e storico cambiano. */
async function refreshAfterTeamChange() {
  project.value = await getProject(p.value.id);
  log.value = null;
}

/** Passa proprietà: i membri attivi diversi dal proprietario (dal dettaglio, che ha i membri attivi). */
const candidates = computed(() =>
  project.value
    ? transferCandidates(project.value, { active: project.value.members.map((m) => ({ ...m, leftAt: null })), past: [] })
    : [],
);
const memberName = (m: { user: { firstName: string; lastName: string } }) => `${m.user.firstName} ${m.user.lastName}`;
const transferOpen = ref(false);
const newOwnerId = ref<string | null>(null);
const newOwnerMissing = ref(false);
const transferError = ref<string | null>(null);
function openTransfer() {
  newOwnerId.value = null;
  newOwnerMissing.value = false;
  transferError.value = null;
  transferOpen.value = true;
}
async function confirmTransfer(reason: string | undefined) {
  if (!newOwnerId.value) {
    newOwnerMissing.value = true;
    return;
  }
  if (!reason) return;
  busy.value = true;
  transferError.value = null;
  try {
    const next = candidates.value.find((m) => m.user.id === newOwnerId.value);
    await transferOwnership(p.value.id, newOwnerId.value, reason);
    transferOpen.value = false;
    await refreshAfterTeamChange();
    actionDone.value = t('members.transferred', { name: next ? memberName(next) : '' });
  } catch (err) {
    transferError.value = t(memberErrorKey(err));
  } finally {
    busy.value = false;
  }
}

// ─── Gestione ruolo ───
const managedRoleId = ref<string | null>(null);
const managedRole = computed(() => project.value?.roles.find((r) => r.id === managedRoleId.value) ?? null);
const manageOpen = computed({
  get: () => managedRoleId.value !== null,
  set: (open: boolean) => {
    if (!open) managedRoleId.value = null;
  },
});
function onRoleUpdated(updated: ProjectDetail) {
  project.value = updated;
  log.value = null;
}

const seatsPercent = (taken: number, total: number) => (total > 0 ? Math.round((taken / total) * 100) : 0);

// ─── Candidature (RF-10) ───
const applyRoleId = ref<string | null>(null);
const applyRole = computed(() => project.value?.roles.find((r) => r.id === applyRoleId.value) ?? null);
const applyOpen = computed({
  get: () => applyRoleId.value !== null,
  set: (open: boolean) => {
    if (!open) applyRoleId.value = null;
  },
});
const myApplication = (roleId: string) => project.value?.myApplications.find((a) => a.roleId === roleId) ?? null;
const canApplyTo = (role: { status: string; seatsFree: number }) =>
  !!can.value?.canApply && role.status === 'APERTO' && role.seatsFree > 0;

async function onApplied() {
  actionError.value = null;
  actionDone.value = t('requests.apply.sent');
  project.value = await getProject(p.value.id);
}

async function withdrawMine(applicationId: string) {
  busy.value = true;
  actionError.value = actionDone.value = null;
  try {
    await withdrawApplication(applicationId);
    project.value = await getProject(p.value.id);
    actionDone.value = t('requests.mine.withdrawn');
  } catch (err) {
    actionError.value = t(requestErrorKey(err));
  } finally {
    busy.value = false;
  }
}

/** Scheda Candidature (solo il proprietario): caricata quando si apre. */
const requests = ref<{ applications: Application[]; invitations: Invitation[] } | null>(null);
const requestsError = ref<string | null>(null);
async function loadRequests() {
  if (!project.value) return;
  try {
    requests.value = await getProjectRequests(project.value.id);
    requestsError.value = null;
  } catch (err) {
    requestsError.value = t(requestErrorKey(err));
  }
}
watch(tab, (value) => {
  if (value === 'requests' && !requests.value) void loadRequests();
});

const respond = useRespond(async () => {
  project.value = await getProject(p.value.id);
  log.value = null;
  await loadRequests();
});
function answer(a: Application, accept: boolean) {
  const name = `${a.applicant.firstName} ${a.applicant.lastName}`;
  respond.open({
    title: t(accept ? 'requests.received.acceptTitle' : 'requests.received.rejectTitle', { name, role: a.role.title }),
    accept,
    run: (message) => (accept ? acceptApplication(a.id, message) : rejectApplication(a.id, message)),
    doneText: t(accept ? 'requests.received.accepted' : 'requests.received.rejected', { name }),
  });
}
async function withdrawSent(i: Invitation) {
  requestsError.value = null;
  try {
    await withdrawInvitation(i.id);
    respond.done.value = t('requests.mine.withdrawn');
    await loadRequests();
  } catch (err) {
    requestsError.value = t(requestErrorKey(err));
  }
}

// In fondo: `immediate` chiama subito `load`, che usa le variabili dichiarate sopra.
watch(() => String(route.params.id), load, { immediate: true });
</script>

<template>
  <section class="detail">
    <div v-if="loading" class="center"><ProgressSpinner :aria-label="t('projects.loading')" /></div>

    <div v-else-if="notFound" class="center">
      <p>{{ t('projects.detail.notFound') }}</p>
      <RouterLink :to="{ name: 'home' }">{{ t('projects.detail.backHome') }}</RouterLink>
    </div>

    <Message v-else-if="loadError" severity="error" :closable="false">{{ loadError }}</Message>

    <template v-else-if="project">
      <!-- Avvisi di stato -->
      <Message v-if="p.deletedAt" severity="error" :closable="false">
        {{ t('projects.detail.deletedBanner', { date: formatDate(p.deletedAt), reason: p.deletionReason ?? '—' }) }}
      </Message>
      <Message v-else-if="p.hidden" severity="warn" :closable="false">
        {{ can?.canModerate ? t('projects.detail.hiddenBannerAdmin') : t('projects.detail.hiddenBanner') }}
      </Message>
      <Message v-if="p.status === 'CONCLUSO' && p.concludedAt" severity="info" :closable="false">
        {{ t('projects.detail.concludedBanner', { date: formatDate(p.concludedAt) }) }}
      </Message>

      <div class="layout">
        <div class="main">
          <!-- Intestazione -->
          <header class="head">
            <img v-if="p.imageUrl" :src="p.imageUrl" alt="" class="cover">
            <div class="head-text">
              <div class="meta">
                <StatusTag :status="p.status" />
                <span>{{ t('projects.detail.createdOn', { date: formatDate(p.createdAt) }) }}</span>
              </div>
              <h1>{{ p.title }}</h1>
              <UserChip :user="p.owner" :subtitle="t('projects.detail.owner')" />
              <ReportButton v-if="can?.canReport" target-type="PROGETTO" :target-id="p.id" size="small" class="report" />
            </div>
          </header>

          <div aria-live="polite">
            <Message v-if="actionError" severity="error" :closable="false">{{ actionError }}</Message>
            <Message v-else-if="actionDone" severity="success" :closable="false">{{ actionDone }}</Message>
          </div>

          <Tabs v-model:value="tab">
            <TabList>
              <Tab value="overview">{{ t('projects.detail.tabs.overview') }}</Tab>
              <Tab value="team">{{ t('projects.detail.tabs.team') }} ({{ p.members.length }})</Tab>
              <Tab v-if="can?.canViewApplications" value="requests">
                {{ t('requests.received.tab') }}<template v-if="p.pendingApplications"> ({{ p.pendingApplications }})</template>
              </Tab>
              <Tab v-if="can?.canViewLog" value="log">{{ t('projects.detail.tabs.log') }}</Tab>
            </TabList>
            <TabPanels>
              <!-- Panoramica -->
              <TabPanel value="overview">
                <p class="description">{{ p.description }}</p>
                <h2>{{ t('projects.detail.rolesTitle') }}</h2>
                <p v-if="!p.roles.length" class="muted">{{ t('projects.detail.noRoles') }}</p>
                <ul class="roles">
                  <li
                    v-for="role in p.roles"
                    :id="`role-${role.id}`"
                    :key="role.id"
                    class="role"
                    :class="{ match: role.matchesMe }"
                    tabindex="-1"
                    :aria-labelledby="`role-${role.id}-title`"
                  >
                    <div class="role-head">
                      <h3 :id="`role-${role.id}-title`">{{ role.title }}</h3>
                      <StatusTag :status="role.status" kind="role" />
                      <Tag v-if="role.matchesMe" :value="t('projects.matchesMe')" severity="info" />
                    </div>
                    <p v-if="role.description" class="muted">{{ role.description }}</p>
                    <ul v-if="role.skills.length" class="skills">
                      <li v-for="skill in role.skills" :key="skill.skillId">
                        {{ skill.name }} ·
                        {{ skill.minLevel ? t(`skillLevel.${skill.minLevel}`) : t('projects.detail.anyLevel') }}
                      </li>
                    </ul>
                    <p v-else class="muted">{{ t('projects.detail.noSkillsRequired') }}</p>
                    <div class="seats">
                      <ProgressBar
                        :value="seatsPercent(role.seatsTaken, role.seats)"
                        :show-value="false"
                        :aria-label="t('projects.detail.seatsTaken', { taken: role.seatsTaken, total: role.seats })"
                      />
                      <span>{{ t('projects.detail.seatsTaken', { taken: role.seatsTaken, total: role.seats }) }}</span>
                    </div>
                    <div v-if="myApplication(role.id)" class="applied">
                      <span>{{ t('requests.apply.alreadySent') }}</span>
                      <Button
                        :label="t('requests.withdraw')"
                        :aria-label="t('requests.apply.withdrawFor', { role: role.title })"
                        severity="danger"
                        text
                        size="small"
                        :loading="busy"
                        @click="withdrawMine(myApplication(role.id)!.id)"
                      />
                    </div>
                    <Button
                      v-else-if="canApplyTo(role)"
                      :label="t('requests.apply.button')"
                      :aria-label="t('requests.apply.buttonFor', { role: role.title })"
                      size="small"
                      class="self-start"
                      @click="applyRoleId = role.id"
                    />
                    <Button
                      v-if="can?.canManageRoles"
                      :label="t('projects.detail.manage.manageRole')"
                      :aria-label="t('projects.detail.manage.manageRoleOf', { role: role.title })"
                      severity="secondary"
                      outlined
                      size="small"
                      @click="managedRoleId = role.id"
                    />
                  </li>
                </ul>
              </TabPanel>

              <!-- Team (RF-12) -->
              <TabPanel value="team">
                <TeamPanel :project="p" @changed="refreshAfterTeamChange" />
              </TabPanel>

              <!-- Candidature (solo il proprietario) -->
              <TabPanel v-if="can?.canViewApplications" value="requests">
                <div aria-live="polite">
                  <Message v-if="requestsError" severity="error" :closable="false">{{ requestsError }}</Message>
                  <Message v-else-if="respond.done.value" severity="success" :closable="false">{{ respond.done.value }}</Message>
                </div>
                <ProgressSpinner v-if="!requests && !requestsError" style="width: 2rem; height: 2rem" :aria-label="t('projects.loading')" />
                <template v-else-if="requests">
                  <h2>{{ t('requests.received.title') }}</h2>
                  <p v-if="!requests.applications.length" class="muted">{{ t('requests.received.none') }}</p>
                  <ul v-else class="request-list">
                    <li v-for="a in requests.applications" :key="a.id">
                      <ApplicationCard :application="a" @accept="answer(a, true)" @reject="answer(a, false)" />
                    </li>
                  </ul>
                  <h2>{{ t('requests.received.sentInvitations') }}</h2>
                  <p v-if="!requests.invitations.length" class="muted">{{ t('requests.received.noInvitations') }}</p>
                  <ul v-else class="request-list">
                    <li v-for="i in requests.invitations" :key="i.id" class="invitation">
                      <span>
                        {{ t('requests.received.invitationLine', { name: `${i.invitee.firstName} ${i.invitee.lastName}`, role: i.role.title, date: formatDate(i.expiresAt) }) }}
                        <small class="muted">· {{ relativeTime(i.createdAt) }}</small>
                      </span>
                      <Button
                        :label="t('requests.withdraw')"
                        :aria-label="t('requests.mine.withdrawInvitation', { name: `${i.invitee.firstName} ${i.invitee.lastName}` })"
                        severity="danger"
                        outlined
                        size="small"
                        @click="withdrawSent(i)"
                      />
                    </li>
                  </ul>
                </template>
              </TabPanel>

              <!-- Storico -->
              <TabPanel v-if="can?.canViewLog" value="log">
                <Message v-if="logError" severity="error" :closable="false">{{ logError }}</Message>
                <ProgressSpinner v-else-if="!log" style="width: 2rem; height: 2rem" :aria-label="t('projects.loading')" />
                <p v-else-if="!log.length" class="muted">{{ t('projects.detail.logEmpty') }}</p>
                <ol v-else class="log">
                  <li v-for="entry in log" :key="entry.id">
                    <time :datetime="entry.createdAt">{{ formatDateTime(entry.createdAt) }}</time>
                    <span>{{ logEntryText(entry, t) }}</span>
                    <span v-if="entry.reason" class="muted">{{ t('projects.detail.logReason', { reason: entry.reason }) }}</span>
                  </li>
                </ol>
              </TabPanel>
            </TabPanels>
          </Tabs>
        </div>

        <!-- Azioni del proprietario -->
        <aside v-if="showManage" class="side" :aria-label="t('projects.detail.manage.title')">
          <h2>{{ t('projects.detail.manage.title') }}</h2>
          <RouterLink
            v-if="can?.canEdit"
            v-slot="{ navigate, href }"
            :to="{ name: 'project-edit', params: { id: p.id } }"
            custom
          >
            <Button as="a" :href="href" :label="t('projects.detail.manage.edit')" severity="secondary" outlined @click="navigate" />
          </RouterLink>
          <template v-if="can?.canChangeStatus">
            <Button
              :label="t('projects.detail.manage.changeStatus')"
              severity="secondary"
              outlined
              aria-haspopup="true"
              aria-controls="status-menu"
              :loading="busy && !confirmConclude"
              @click="(e) => statusMenu?.toggle(e)"
            />
            <Menu id="status-menu" ref="statusMenu" :model="statusItems" popup />
          </template>
          <Button
            v-if="candidates.length"
            :label="t('members.transfer')"
            severity="secondary"
            outlined
            @click="openTransfer"
          />
          <Button
            v-if="can?.canDelete"
            :label="t('projects.detail.manage.delete')"
            severity="danger"
            outlined
            @click="deleting = true"
          />
        </aside>
      </div>

      <Dialog v-model:visible="confirmConclude" modal :header="t('projects.detail.conclude.title')" :style="{ width: 'min(28rem, 95vw)' }">
        <p>{{ t('projects.detail.conclude.text') }}</p>
        <div class="dialog-actions">
          <Button :label="t('projects.detail.conclude.cancel')" severity="secondary" text @click="confirmConclude = false" />
          <Button :label="t('projects.detail.conclude.confirm')" :loading="busy" @click="setStatus('CONCLUSO')" />
        </div>
      </Dialog>

      <ReasonDialog
        v-model:visible="deleting"
        :title="t('projects.detail.deleteDialog.title')"
        :description="t('projects.detail.deleteDialog.description')"
        :confirm-label="t('projects.detail.deleteDialog.confirm')"
        required
        :error="deleteError"
        :loading="busy"
        @confirm="confirmDelete"
      />

      <ReasonDialog
        v-model:visible="transferOpen"
        :title="t('members.transferTitle')"
        :description="t('members.transferDescription')"
        :confirm-label="t('members.transferConfirm')"
        required
        :danger="false"
        :error="transferError"
        :loading="busy"
        @confirm="confirmTransfer"
      >
        <div class="transfer-field">
          <label id="new-owner-label" for="new-owner">{{ t('members.transferTo') }}</label>
          <Select
            v-model="newOwnerId"
            input-id="new-owner"
            aria-labelledby="new-owner-label"
            :options="candidates"
            :option-label="memberName"
            option-value="user.id"
            :placeholder="t('members.transferPlaceholder')"
            :invalid="newOwnerMissing"
            :aria-describedby="newOwnerMissing ? 'new-owner-error' : undefined"
            fluid
            @update:model-value="newOwnerMissing = false"
          />
          <small v-if="newOwnerMissing" id="new-owner-error" class="transfer-error">{{ t('members.transferRequired') }}</small>
        </div>
      </ReasonDialog>

      <ApplyDialog v-model:visible="applyOpen" :role="applyRole" :project-title="p.title" @applied="onApplied" />
      <RespondDialog
        v-model:visible="respond.visible.value"
        :title="respond.title.value"
        :accept="respond.accept.value"
        :loading="respond.loading.value"
        :error="respond.error.value"
        @confirm="respond.confirm"
      />
      <ManageRoleDialog v-model:visible="manageOpen" :project-id="p.id" :role="managedRole" @updated="onRoleUpdated" />
    </template>
  </section>
</template>

<style scoped>
.detail {
  max-width: 72rem;
  margin: 0 auto;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 3rem 1rem;
}
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.5rem;
}
@media (min-width: 960px) {
  .layout {
    grid-template-columns: minmax(0, 1fr) 18rem;
    align-items: start;
  }
}
.head {
  display: flex;
  flex-wrap: wrap;
  gap: 1.25rem;
  margin-bottom: 1rem;
}
.cover {
  width: min(100%, 16rem);
  aspect-ratio: 16 / 10;
  object-fit: cover;
  border-radius: 1rem;
}
.head-text {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  min-width: 0;
  flex: 1;
}
.meta {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  color: var(--p-text-muted-color);
  font-size: 0.9rem;
}
h1 {
  margin: 0;
  font-size: 1.7rem;
}
h2 {
  font-size: 1.1rem;
  margin: 1rem 0 0.75rem;
}
.description {
  white-space: pre-line;
  margin-top: 0;
}
.muted {
  color: var(--p-text-muted-color);
  margin: 0;
}
.roles,
.members,
.skills,
.log {
  list-style: none;
  margin: 0;
  padding: 0;
}
.roles {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.role {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.9rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.6rem;
}
.role.match {
  border-color: var(--p-primary-color);
}
.role:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}
.role-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.role-head h3 {
  margin: 0;
  font-size: 1.05rem;
}
.skills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.skills li {
  border-radius: 999px;
  padding: 0.2rem 0.65rem;
  font-size: 0.85rem;
  background: var(--p-surface-100);
}
.seats {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  width: 100%;
  font-size: 0.9rem;
}
.seats :deep(.p-progressbar) {
  height: 0.5rem;
}
.members {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.log {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  border-left: 2px solid var(--p-content-border-color);
  padding-left: 1rem;
}
.log li {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.log time {
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
}
.side {
  border: 1px solid var(--p-content-border-color);
  border-radius: 1rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.side h2 {
  margin: 0 0 0.25rem;
}
.transfer-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.transfer-field label {
  font-weight: 600;
}
.transfer-error {
  color: var(--p-red-600);
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
.applied {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--p-text-muted-color);
}
.self-start {
  align-self: flex-start;
}
.request-list {
  list-style: none;
  margin: 0 0 1.25rem;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.invitation {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
</style>
