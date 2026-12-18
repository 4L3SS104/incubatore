<script setup lang="ts">
// U3 · Dettaglio progetto (RF-08, RF-09, RF-10): intestazione, schede Panoramica · Team · Candidature · Storico,
// azioni del proprietario, Candidati / Ritira. Uscita e gestione membri (RF-12), Segnala e moderazione (RF-16) si aggiungono qui.
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Menu from 'primevue/menu';
import Select from 'primevue/select';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import MaskIcon from '@/components/layout/MaskIcon.vue';
import arrowIcon from '@/assets/icons/arrow-right.svg';
import clockIcon from '@/assets/icons/clock.svg';
import editIcon from '@/assets/icons/edit.svg';
import starWhite from '@/assets/icons/star-white.svg';
import swapIcon from '@/assets/icons/swap.svg';
import trashIcon from '@/assets/icons/trash.svg';
import usersIcon from '@/assets/icons/users-dark.svg';
import { ApiError } from '@/api/client';
import {
  changeProjectStatus,
  deleteProject,
  getProject,
  getProjectLog,
  isFinished,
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
import ModerateButton from '@/components/ModerateButton.vue';
import ReportButton from '@/components/ReportButton.vue';
import StatusTag from '@/components/StatusTag.vue';
import UserChip from '@/components/UserChip.vue';
import { formatDate, formatDateTime, relativeTime } from '@/utils/relative-time';
import { memberErrorKey, transferOwnership } from '@/api/members';
import { transferCandidates } from './team-actions';
import { logEntryText } from './log-format';
import { seatsPercent, teamPreview } from './project-detail-format';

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
/** Stato definitivo da confermare: CONCLUSO o ABBANDONATO. */
const closing = ref<'CONCLUSO' | 'ABBANDONATO'>('CONCLUSO');
const confirmClosing = ref(false);

function requestStatus(status: ProjectStatus) {
  if (status === 'CONCLUSO' || status === 'ABBANDONATO') {
    closing.value = status;
    confirmClosing.value = true;
  } else void setStatus(status);
}

async function setStatus(status: ProjectStatus) {
  busy.value = true;
  actionError.value = actionDone.value = null;
  try {
    project.value = await changeProjectStatus(p.value.id, status);
    log.value = null;
    actionDone.value = t('projects.detail.statusChanged', { status: t(`projectStatus.${status}`) });
    confirmClosing.value = false;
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
async function reloadProject() {
  project.value = await getProject(p.value.id);
}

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

// ─── Colonna laterale (D2): ruoli e posti, team ───
const team = computed(() => teamPreview(p.value.members));
const memberSubtitle = (m: { isOwner: boolean; roleTitle: string | null }) =>
  m.isOwner ? t('projects.detail.owner') : (m.roleTitle ?? '');
/** "Gestisci ruoli e posti": apre la Panoramica e porta il focus sull'elenco dei ruoli (ognuno ha il suo "Gestisci"). */
async function goToRoles() {
  tab.value = 'overview';
  await nextTick();
  document.getElementById('roles-title')?.focus();
}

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
      <Message v-if="isFinished(p.status) && p.concludedAt" severity="info" :closable="false">
        {{ t(`projects.detail.closedBanner.${p.status}`, { date: formatDate(p.concludedAt) }) }}
      </Message>

      <div class="layout">
        <div class="main">
          <!-- Intestazione: su mobile copertina larga (05), su desktop immagine a sinistra e testi a destra (D2) -->
          <header class="head">
            <div v-if="p.imageUrl" class="cover"><img :src="p.imageUrl" alt=""></div>
            <div class="head-text">
              <div class="meta">
                <StatusTag :status="p.status" />
                <span>{{ t('projects.detail.createdOn', { date: formatDate(p.createdAt) }) }}</span>
              </div>
              <h1>{{ p.title }}</h1>
              <p class="description desktop-only">{{ p.description }}</p>
              <div class="owner-row">
                <UserChip :user="p.owner" :subtitle="t('projects.detail.owner')" class="owner" />
                <ReportButton v-if="can?.canReport" target-type="PROGETTO" :target-id="p.id" size="small" />
                <ModerateButton
                  v-if="can?.canModerate"
                  target-type="PROGETTO"
                  :target-id="p.id"
                  :hidden="p.hidden"
                  :name="p.title"
                  size="small"
                  @done="reloadProject"
                />
              </div>
            </div>
          </header>

          <div aria-live="polite">
            <Message v-if="actionError" severity="error" :closable="false">{{ actionError }}</Message>
            <Message v-else-if="actionDone" severity="success" :closable="false">{{ actionDone }}</Message>
          </div>

          <Tabs v-model:value="tab" class="nido-tabs">
            <TabList>
              <Tab value="overview">{{ t('projects.detail.tabs.overview') }}</Tab>
              <Tab value="team">
                {{ t('projects.detail.tabs.team') }}
                <span class="count">{{ p.members.length }}</span>
              </Tab>
              <Tab v-if="can?.canViewApplications" value="requests">
                {{ t('requests.received.tab') }}
                <span v-if="p.pendingApplications" class="count accent">{{ p.pendingApplications }}</span>
              </Tab>
              <Tab v-if="can?.canViewLog" value="log">{{ t('projects.detail.tabs.log') }}</Tab>
            </TabList>
            <TabPanels>
              <!-- Panoramica -->
              <TabPanel value="overview">
                <p class="description mobile-only">{{ p.description }}</p>
                <h2 id="roles-title" tabindex="-1">{{ t('projects.detail.rolesTitle') }}</h2>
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
                      <div class="role-text">
                        <h3 :id="`role-${role.id}-title`">{{ role.title }}</h3>
                        <p v-if="role.description" class="muted small">{{ role.description }}</p>
                      </div>
                      <span class="occupied">{{ t('projects.detail.occupied', { taken: role.seatsTaken, total: role.seats }) }}</span>
                    </div>
                    <div class="bar" aria-hidden="true">
                      <span :style="{ width: `${seatsPercent(role.seatsTaken, role.seats)}%` }" />
                    </div>
                    <div v-if="role.matchesMe || role.status !== 'APERTO'" class="role-tags">
                      <span v-if="role.matchesMe" class="match-pill">
                        <img :src="starWhite" alt="" width="12" height="12">{{ t('projects.matchesMe') }}
                      </span>
                      <StatusTag v-if="role.status !== 'APERTO'" :status="role.status" kind="role" />
                    </div>
                    <ul v-if="role.skills.length" class="skills">
                      <li v-for="skill in role.skills" :key="skill.skillId">
                        {{ skill.name }} ·
                        {{ skill.minLevel ? t('projects.detail.minLevel', { level: t(`skillLevel.${skill.minLevel}`) }) : t('projects.detail.anyLevel') }}
                      </li>
                    </ul>
                    <p v-else class="muted small">{{ t('projects.detail.noSkillsRequired') }}</p>
                    <div v-if="myApplication(role.id)" class="applied">
                      <MaskIcon :src="clockIcon" :size="16" />
                      <span>{{ t('projects.detail.applicationPending') }}</span>
                      <button
                        type="button"
                        class="withdraw"
                        :aria-label="t('requests.apply.withdrawFor', { role: role.title })"
                        :disabled="busy"
                        @click="withdrawMine(myApplication(role.id)!.id)"
                      >
                        {{ t('requests.withdraw') }}
                      </button>
                    </div>
                    <Button
                      v-else-if="canApplyTo(role)"
                      :label="t('projects.detail.applyForRole')"
                      :aria-label="t('requests.apply.buttonFor', { role: role.title })"
                      class="apply"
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
                      <MaskIcon :src="arrowIcon" :size="16" />
                      <span class="invitation-text">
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

        <!-- Colonna laterale (D2): azioni del proprietario, ruoli e posti, team -->
        <aside class="side" :aria-label="t('projects.detail.sideLabel')">
          <section v-if="showManage" class="box manage" aria-labelledby="manage-title">
            <h2 id="manage-title">{{ t('projects.detail.manage.title') }}</h2>
            <RouterLink
              v-if="can?.canEdit"
              v-slot="{ navigate, href }"
              :to="{ name: 'project-edit', params: { id: p.id } }"
              custom
            >
              <Button as="a" :href="href" :label="t('projects.detail.manage.edit')" severity="secondary" outlined class="side-btn" @click="navigate">
                <template #icon><MaskIcon :src="editIcon" :size="16" /></template>
              </Button>
            </RouterLink>
            <template v-if="can?.canChangeStatus">
              <Button
                :label="t('projects.detail.manage.changeStatus')"
                severity="secondary"
                outlined
                class="side-btn"
                aria-haspopup="true"
                aria-controls="status-menu"
                :loading="busy && !confirmClosing"
                @click="(e) => statusMenu?.toggle(e)"
              >
                <template #icon><MaskIcon :src="swapIcon" :size="16" /></template>
              </Button>
              <Menu id="status-menu" ref="statusMenu" :model="statusItems" popup />
            </template>
            <Button
              v-if="can?.canManageRoles && p.roles.length"
              :label="t('projects.detail.manage.roles')"
              severity="secondary"
              outlined
              class="side-btn"
              @click="goToRoles"
            >
              <template #icon><MaskIcon :src="usersIcon" :size="16" /></template>
            </Button>
            <Button
              v-if="candidates.length"
              :label="t('members.transfer')"
              severity="secondary"
              outlined
              class="side-btn"
              @click="openTransfer"
            >
              <template #icon><MaskIcon :src="arrowIcon" :size="16" /></template>
            </Button>
            <Button
              v-if="can?.canDelete"
              :label="t('projects.detail.manage.delete')"
              severity="danger"
              outlined
              class="side-btn danger"
              @click="deleting = true"
            >
              <template #icon><MaskIcon :src="trashIcon" :size="16" /></template>
            </Button>
          </section>

          <section v-if="p.roles.length" class="box extra" aria-labelledby="seats-title">
            <h2 id="seats-title">{{ t('projects.detail.seatsTitle') }}</h2>
            <ul class="seat-list">
              <li v-for="role in p.roles" :key="role.id">
                <span class="seat-row">
                  <span>{{ role.title }}</span>
                  <span class="seat-count" :aria-label="t('projects.detail.seatsTaken', { taken: role.seatsTaken, total: role.seats })">
                    {{ role.seatsTaken }}/{{ role.seats }}
                  </span>
                </span>
                <span class="bar" aria-hidden="true">
                  <span :style="{ width: `${seatsPercent(role.seatsTaken, role.seats)}%` }" />
                </span>
              </li>
            </ul>
          </section>

          <section class="box extra" aria-labelledby="side-team-title">
            <h2 id="side-team-title">{{ t('projects.detail.tabs.team') }}</h2>
            <ul class="team-list">
              <li v-for="m in team.shown" :key="m.user.id">
                <UserChip :user="m.user" :subtitle="memberSubtitle(m)" class="member" />
              </li>
            </ul>
            <button v-if="team.more" type="button" class="more" @click="tab = 'team'">
              {{ t('projects.detail.teamMore', { n: team.more }) }}
            </button>
          </section>
        </aside>
      </div>

      <Dialog v-model:visible="confirmClosing" modal :header="t(`projects.detail.closing.${closing}.title`)" :style="{ width: 'min(28rem, 95vw)' }">
        <p>{{ t(`projects.detail.closing.${closing}.text`) }}</p>
        <div class="dialog-actions">
          <Button :label="t('projects.detail.closing.cancel')" severity="secondary" text @click="confirmClosing = false" />
          <Button :label="t(`projects.detail.closing.${closing}.confirm`)" :loading="busy" @click="setStatus(closing)" />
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
  max-width: 76rem;
  margin: 0 auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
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
  gap: 16px;
}
.main {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}
.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.muted {
  color: var(--nido-text-muted);
  margin: 0;
}
.small {
  font-size: var(--nido-fs-xs);
}
h2 {
  margin: 0;
  font-size: var(--nido-fs-md);
  font-weight: 700;
}
h2:focus-visible {
  outline: 2px solid var(--nido-accent);
  outline-offset: 2px;
}

/* ─── Intestazione ─── */
.head {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.cover {
  margin: -16px -16px 0;
  height: 200px;
  overflow: hidden;
}
.cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.head-text {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-xs);
}
h1 {
  margin: 0;
  color: var(--nido-text);
  font-size: var(--nido-fs-xl);
  line-height: 28px;
  font-weight: 700;
}
.description {
  margin: 0;
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-sm);
  line-height: 20px;
  white-space: pre-line;
}
.owner-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.owner :deep(.name),
.member :deep(.name) {
  font-size: var(--nido-fs-sm);
}
.owner :deep(.subtitle),
.member :deep(.subtitle) {
  font-size: var(--nido-fs-xs);
}
.owner :deep(.p-avatar) {
  width: 32px;
  height: 32px;
  font-size: var(--nido-fs-xs);
}

/* ─── Panoramica: card dei ruoli ─── */
:deep(.p-tabpanels) {
  padding: 14px 0 0;
  background: transparent;
}
:deep(.p-tabpanel) {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.roles,
.skills,
.log,
.seat-list,
.team-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.roles {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.role {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border: 1px solid var(--nido-border);
  border-radius: var(--nido-radius-card);
  background: var(--nido-surface);
}
.role.match {
  border-color: var(--nido-violet);
}
.role:focus-visible {
  outline: 2px solid var(--nido-accent);
  outline-offset: 2px;
}
.role-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.role-text {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.role-text h3 {
  margin: 0;
  color: var(--nido-text);
  font-size: var(--nido-fs-md);
  font-weight: 700;
}
.occupied,
.seat-count {
  flex: none;
  color: var(--nido-violet-text);
  font-size: var(--nido-fs-xs);
  font-weight: 600;
}
.bar {
  display: block;
  position: relative;
  height: 6px;
  border-radius: 3px;
  background: var(--nido-violet-track);
  overflow: hidden;
}
.bar > span {
  display: block;
  height: 100%;
  min-width: 6px;
  border-radius: 3px;
  background: var(--nido-violet);
}
.role-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.match-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-violet);
  color: var(--nido-on-accent);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
}
.skills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.skills li {
  padding: 4px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-chip-bg);
  color: var(--nido-text);
  font-size: var(--nido-fs-xs);
  font-weight: 500;
}
.apply {
  width: 100%;
}
.role > .p-button-outlined {
  align-self: flex-start;
}
.applied {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 8px 8px 12px;
  border-radius: 12px;
  background: var(--nido-warn-soft);
  color: var(--nido-warn-text);
  font-size: var(--nido-fs-sm);
  font-weight: 600;
}
.applied span {
  flex: 1;
}
.withdraw {
  padding: 4px 8px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--nido-text);
  font: inherit;
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  cursor: pointer;
}
.withdraw:hover {
  background: var(--nido-surface-hover);
}
.withdraw:focus-visible,
.more:focus-visible {
  outline: 2px solid var(--nido-accent);
}

/* ─── Candidature e inviti ─── */
.request-list {
  list-style: none;
  margin: 0 0 8px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.invitation {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--nido-border);
  border-radius: var(--nido-radius-card);
  background: var(--nido-surface);
  font-size: var(--nido-fs-sm);
}
.invitation-text {
  flex: 1;
}

/* ─── Storico ─── */
.log {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  border-left: 2px solid var(--nido-border);
  padding-left: 1rem;
}
.log li {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.log time {
  font-size: var(--nido-fs-xs);
  color: var(--nido-text-muted);
}

/* ─── Colonna laterale ─── */
.box {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--nido-border);
  border-radius: var(--nido-radius-card);
  background: var(--nido-surface);
}
.box h2 {
  font-size: var(--nido-fs-sm);
}
.manage {
  gap: 8px;
}
.side-btn {
  justify-content: flex-start;
  width: 100%;
  border-color: var(--nido-border);
  color: var(--nido-text);
  font-weight: 600;
}
.side-btn.danger {
  border-color: var(--nido-danger-border);
  color: var(--nido-danger-text);
}
.seat-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.seat-list li {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.seat-row {
  display: flex;
  gap: 8px;
  color: var(--nido-text);
  font-size: var(--nido-fs-sm);
  font-weight: 600;
}
.seat-row > span:first-child {
  flex: 1;
}
.team-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.member :deep(.p-avatar) {
  width: 32px;
  height: 32px;
  font-size: var(--nido-fs-xs);
}
.more {
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--nido-accent);
  font: inherit;
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  cursor: pointer;
}

/* ─── Dialoghi ─── */
.transfer-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.transfer-field label {
  font-weight: 600;
}
.transfer-error {
  color: var(--nido-danger-text);
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

/* Mobile (05): copertina larga, descrizione nella Panoramica; la colonna ha solo le azioni del proprietario. */
.desktop-only,
.extra {
  display: none;
}

/* Desktop (D2): immagine a sinistra, colonna laterale da 320px. */
@media (min-width: 960px) {
  .detail {
    padding: 28px 32px;
  }
  .layout {
    grid-template-columns: minmax(0, 800px) 320px;
    justify-content: center;
    align-items: start;
    gap: 32px;
  }
  .head {
    flex-direction: row;
    align-items: center;
    gap: 20px;
  }
  .cover {
    flex: none;
    width: 220px;
    height: 150px;
    margin: 0;
    border-radius: 16px;
  }
  h1 {
    font-size: var(--nido-fs-2xl);
    line-height: 34px;
  }
  .desktop-only {
    display: block;
  }
  .mobile-only {
    display: none;
  }
  .extra {
    display: flex;
  }
}
</style>
