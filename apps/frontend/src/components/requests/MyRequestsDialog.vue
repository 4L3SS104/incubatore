<script setup lang="ts">
/**
 * M1 · "Le mie richieste" (RF-10, RF-11): candidature e inviti **inviati**. Si apre ovunque con `?richieste=1`.
 * Filtro in attesa (predefinito) / tutte; Ritira finché sono in attesa. A tutto schermo su mobile.
 */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import SelectButton from 'primevue/selectbutton';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import {
  type Application,
  getMyApplications,
  getSentInvitations,
  type Invitation,
  requestErrorKey,
  withdrawApplication,
  withdrawInvitation,
} from '@/api/requests';
import StatusTag from '@/components/StatusTag.vue';
import { formatDate } from '@/utils/relative-time';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const visible = computed({
  get: () => route.query.richieste === '1',
  set: (open: boolean) => {
    if (!open) {
      const { richieste: _, ...query } = route.query;
      void router.replace({ query });
    }
  },
});

const tab = ref('applications');
const onlyPending = ref(true);
const filterOptions = computed(() => [
  { value: true, label: t('requests.mine.pending') },
  { value: false, label: t('requests.mine.all') },
]);
const applications = ref<Application[]>([]);
const invitations = ref<Invitation[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const done = ref<string | null>(null);
const busyId = ref<string | null>(null);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const status = onlyPending.value ? 'IN_ATTESA' : undefined;
    [applications.value, invitations.value] = await Promise.all([getMyApplications(status), getSentInvitations(status)]);
  } catch (err) {
    error.value = t(requestErrorKey(err));
  } finally {
    loading.value = false;
  }
}

watch([visible, onlyPending], ([open]) => {
  if (open) {
    done.value = null;
    void load();
  }
}, { immediate: true });

async function withdraw(kind: 'application' | 'invitation', id: string) {
  busyId.value = id;
  error.value = done.value = null;
  try {
    if (kind === 'application') await withdrawApplication(id);
    else await withdrawInvitation(id);
    done.value = t('requests.mine.withdrawn');
    await load();
  } catch (err) {
    error.value = t(requestErrorKey(err));
  } finally {
    busyId.value = null;
  }
}

/** Su mobile la modale prende tutto lo schermo. */
const mobile = ref(false);
const media = typeof window !== 'undefined' ? window.matchMedia('(max-width: 40rem)') : null;
const syncMedia = () => (mobile.value = media?.matches ?? false);
onMounted(() => {
  syncMedia();
  media?.addEventListener('change', syncMedia);
});
onBeforeUnmount(() => media?.removeEventListener('change', syncMedia));
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="t('requests.mine.title')"
    :style="mobile ? { width: '100vw', height: '100dvh', maxHeight: '100dvh', margin: 0, borderRadius: 0 } : { width: 'min(44rem, 95vw)' }"
  >
    <p class="muted intro">{{ t('requests.mine.intro') }}</p>
    <SelectButton v-model="onlyPending" :options="filterOptions" option-label="label" option-value="value" :allow-empty="false" :aria-label="t('requests.mine.filter')" />

    <div aria-live="polite" class="status">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Message v-else-if="done" severity="success" :closable="false">{{ done }}</Message>
    </div>

    <Tabs v-model:value="tab" class="nido-tabs">
      <TabList>
        <Tab value="applications">{{ t('requests.mine.applications') }} ({{ applications.length }})</Tab>
        <Tab value="invitations">{{ t('requests.mine.invitations') }} ({{ invitations.length }})</Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="applications">
          <ProgressSpinner v-if="loading" style="width: 2rem; height: 2rem" :aria-label="t('requests.loading')" />
          <p v-else-if="!applications.length" class="muted">{{ t('requests.mine.noApplications') }}</p>
          <ul v-else class="rows">
            <li v-for="a in applications" :key="a.id" class="row">
              <div class="what">
                <strong>{{ a.role.title }}</strong>
                <RouterLink v-if="a.project.available" :to="{ name: 'project-detail', params: { id: a.project.id } }" @click="visible = false">
                  {{ a.project.title }}
                </RouterLink>
                <span v-else>{{ a.project.title }}</span>
                <span class="meta">
                  <StatusTag :status="a.status" kind="request" />
                  <small class="muted">{{ t('requests.mine.sentOn', { date: formatDate(a.createdAt) }) }}</small>
                </span>
                <small v-if="a.responseMessage" class="muted">{{ t('requests.mine.response', { message: a.responseMessage }) }}</small>
              </div>
              <Button
                v-if="a.status === 'IN_ATTESA'"
                :label="t('requests.withdraw')"
                :aria-label="t('requests.mine.withdrawApplication', { role: a.role.title, project: a.project.title })"
                severity="danger"
                outlined
                size="small"
                :loading="busyId === a.id"
                @click="withdraw('application', a.id)"
              />
            </li>
          </ul>
        </TabPanel>
        <TabPanel value="invitations">
          <ProgressSpinner v-if="loading" style="width: 2rem; height: 2rem" :aria-label="t('requests.loading')" />
          <p v-else-if="!invitations.length" class="muted">{{ t('requests.mine.noInvitations') }}</p>
          <ul v-else class="rows">
            <li v-for="i in invitations" :key="i.id" class="row">
              <div class="what">
                <strong>{{ i.invitee.firstName }} {{ i.invitee.lastName }}</strong>
                <span>{{ t('requests.mine.asRole', { role: i.role.title, project: i.project.title }) }}</span>
                <span class="meta">
                  <StatusTag :status="i.status" kind="request" />
                  <small class="muted">{{ t('requests.mine.sentOn', { date: formatDate(i.createdAt) }) }}</small>
                </span>
              </div>
              <Button
                v-if="i.status === 'IN_ATTESA'"
                :label="t('requests.withdraw')"
                :aria-label="t('requests.mine.withdrawInvitation', { name: `${i.invitee.firstName} ${i.invitee.lastName}` })"
                severity="danger"
                outlined
                size="small"
                :loading="busyId === i.id"
                @click="withdraw('invitation', i.id)"
              />
            </li>
          </ul>
        </TabPanel>
      </TabPanels>
    </Tabs>
  </Dialog>
</template>

<style scoped>
.intro {
  margin: 0 0 0.75rem;
}
.status {
  margin: 0.5rem 0;
}
.rows {
  list-style: none;
  margin: 0;
  padding: 0;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}
.what {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}
.meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.muted {
  color: var(--p-text-muted-color);
}
</style>
