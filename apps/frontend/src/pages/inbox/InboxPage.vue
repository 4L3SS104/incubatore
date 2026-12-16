<script setup lang="ts">
// U8 · Casella: quello che arriva a me. Notifiche (RF-15), inviti ricevuti (RF-11) e candidature ricevute
// sui miei progetti (RF-10). Quello che ho inviato sta nella modale M1 "Le mie richieste". L'admin ha solo le notifiche.
import Button from 'primevue/button';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import SelectButton from 'primevue/selectbutton';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import {
  acceptApplication,
  acceptInvitation,
  type Application,
  daysLeft,
  getReceivedApplications,
  getReceivedInvitations,
  getRequestSummary,
  type Invitation,
  rejectApplication,
  rejectInvitation,
  requestErrorKey,
  type RequestSummary,
} from '@/api/requests';
import NotificationsList from '@/components/notifications/NotificationsList.vue';
import ApplicationCard from '@/components/requests/ApplicationCard.vue';
import RespondDialog from '@/components/requests/RespondDialog.vue';
import { useRespond } from '@/components/requests/use-respond';
import StatusTag from '@/components/StatusTag.vue';
import UserChip from '@/components/UserChip.vue';
import { useAuthStore } from '@/stores/auth';
import { useNotificationsStore } from '@/stores/notifications';
import { relativeTime } from '@/utils/relative-time';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const notifications = useNotificationsStore();
const isAdmin = computed(() => auth.user?.role === 'ADMIN');

const TABS = ['notifiche', 'inviti', 'candidature'] as const;
const tab = ref<string>(TABS.includes(route.query.scheda as (typeof TABS)[number]) ? (route.query.scheda as string) : 'notifiche');
watch(tab, (scheda) => void router.replace({ query: { ...route.query, scheda } }));

const summary = ref<RequestSummary | null>(null);
const invitations = ref<Invitation[]>([]);
const applications = ref<Application[]>([]);
const onlyPending = ref(true);
const filterOptions = computed(() => [
  { value: true, label: t('requests.mine.pending') },
  { value: false, label: t('requests.mine.all') },
]);
const loading = ref(true);
const error = ref<string | null>(null);

async function load() {
  if (isAdmin.value) {
    loading.value = false;
    return;
  }
  loading.value = true;
  error.value = null;
  try {
    [summary.value, invitations.value, applications.value] = await Promise.all([
      getRequestSummary(),
      getReceivedInvitations(onlyPending.value ? 'IN_ATTESA' : undefined),
      getReceivedApplications(),
    ]);
  } catch (err) {
    error.value = t(requestErrorKey(err));
  } finally {
    loading.value = false;
  }
}
onMounted(load);
watch(onlyPending, load);

const respond = useRespond(load);
const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;

function answerInvitation(i: Invitation, accept: boolean) {
  respond.open({
    title: t(accept ? 'requests.inbox.acceptInvitation' : 'requests.inbox.rejectInvitation', { role: i.role.title, project: i.project.title }),
    accept,
    run: (message) => (accept ? acceptInvitation(i.id, message) : rejectInvitation(i.id, message)),
    doneText: t(accept ? 'requests.inbox.invitationAccepted' : 'requests.inbox.invitationRejected', { project: i.project.title }),
  });
}

function answerApplication(a: Application, accept: boolean) {
  const name = fullName(a.applicant);
  respond.open({
    title: t(accept ? 'requests.received.acceptTitle' : 'requests.received.rejectTitle', { name, role: a.role.title }),
    accept,
    run: (message) => (accept ? acceptApplication(a.id, message) : rejectApplication(a.id, message)),
    doneText: t(accept ? 'requests.received.accepted' : 'requests.received.rejected', { name }),
  });
}

function openMyRequests() {
  void router.replace({ query: { ...route.query, richieste: '1' } });
}
</script>

<template>
  <section class="inbox">
    <h1>{{ t('requests.inbox.title') }}</h1>

    <button v-if="!isAdmin" type="button" class="my-requests" @click="openMyRequests">
      <span>
        <strong>{{ t('requests.mine.title') }}</strong>
        <small class="muted">{{ t('requests.inbox.myRequestsHint', { n: (summary?.applicationsSent ?? 0) + (summary?.invitationsSent ?? 0) }) }}</small>
      </span>
      <span aria-hidden="true">›</span>
    </button>

    <div aria-live="polite">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Message v-else-if="respond.done.value" severity="success" :closable="false">{{ respond.done.value }}</Message>
    </div>

    <Tabs v-model:value="tab" class="nido-tabs">
      <TabList>
        <Tab value="notifiche">
          {{ t('requests.inbox.notifications') }}<template v-if="notifications.unreadCount"> ({{ notifications.unreadCount }})</template>
        </Tab>
        <Tab v-if="!isAdmin" value="inviti">
          {{ t('requests.inbox.invitations') }}<template v-if="summary?.invitationsReceived"> ({{ summary.invitationsReceived }})</template>
        </Tab>
        <Tab v-if="!isAdmin" value="candidature">
          {{ t('requests.inbox.applications') }}<template v-if="summary?.applicationsReceived"> ({{ summary.applicationsReceived }})</template>
        </Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="notifiche">
          <NotificationsList />
        </TabPanel>

        <TabPanel v-if="!isAdmin" value="inviti">
          <SelectButton
            v-model="onlyPending"
            :options="filterOptions"
            option-label="label"
            option-value="value"
            :allow-empty="false"
            :aria-label="t('requests.mine.filter')"
            class="filter"
          />
          <ProgressSpinner v-if="loading" style="width: 2rem; height: 2rem" :aria-label="t('requests.loading')" />
          <p v-else-if="!invitations.length" class="muted">{{ t('requests.inbox.noInvitations') }}</p>
          <ul v-else class="list">
            <li v-for="i in invitations" :key="i.id">
              <article class="card" :aria-label="t('requests.inbox.invitationLabel', { role: i.role.title, project: i.project.title })">
                <div class="top">
                  <UserChip :user="i.inviter" :subtitle="relativeTime(i.createdAt)" />
                  <StatusTag :status="i.status" kind="request" />
                </div>
                <p class="what">
                  {{ t('requests.inbox.invitedAs', { role: i.role.title }) }}
                  <RouterLink v-if="i.project.available" :to="{ name: 'project-detail', params: { id: i.project.id } }">{{ i.project.title }}</RouterLink>
                  <span v-else>{{ i.project.title }}</span>
                </p>
                <blockquote v-if="i.message" class="message">{{ i.message }}</blockquote>
                <div v-if="i.status === 'IN_ATTESA'" class="bottom">
                  <small class="muted">{{ t('requests.expiresIn', daysLeft(i.expiresAt)) }}</small>
                  <span class="spacer" />
                  <Button :label="t('requests.reject')" severity="secondary" outlined size="small" @click="answerInvitation(i, false)" />
                  <Button :label="t('requests.accept')" size="small" @click="answerInvitation(i, true)" />
                </div>
              </article>
            </li>
          </ul>
        </TabPanel>

        <TabPanel v-if="!isAdmin" value="candidature">
          <ProgressSpinner v-if="loading" style="width: 2rem; height: 2rem" :aria-label="t('requests.loading')" />
          <p v-else-if="!applications.length" class="muted">{{ t('requests.inbox.noApplications') }}</p>
          <ul v-else class="list">
            <li v-for="a in applications" :key="a.id">
              <ApplicationCard :application="a" show-project @accept="answerApplication(a, true)" @reject="answerApplication(a, false)" />
            </li>
          </ul>
        </TabPanel>
      </TabPanels>
    </Tabs>

    <RespondDialog
      v-model:visible="respond.visible.value"
      :title="respond.title.value"
      :accept="respond.accept.value"
      :loading="respond.loading.value"
      :error="respond.error.value"
      @confirm="respond.confirm"
    />
  </section>
</template>

<style scoped>
.inbox {
  max-width: 42rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
h1 {
  margin: 0;
}
.my-requests {
  display: flex;
  justify-content: space-between;
  align-items: center;
  text-align: left;
  width: 100%;
  padding: 0.8rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.9rem;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.my-requests span:first-child {
  display: flex;
  flex-direction: column;
}
.my-requests:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}
.filter {
  margin-bottom: 0.75rem;
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.card {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.9rem;
  padding: 0.9rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.top,
.bottom {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.top {
  justify-content: space-between;
}
.what {
  margin: 0;
}
.message {
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-left: 3px solid var(--p-content-border-color);
  white-space: pre-line;
}
.spacer {
  flex: 1;
}
.muted {
  color: var(--p-text-muted-color);
}
</style>
