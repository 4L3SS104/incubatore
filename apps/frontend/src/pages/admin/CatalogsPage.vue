<script setup lang="ts">
// AD5 · Cataloghi (RF-05): percorsi di studio, aree, competenze e proposte degli utenti.
import Badge from 'primevue/badge';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { adminCountProposals } from '@/api/catalog';
import AdminSkillsTable from '@/components/catalog/AdminSkillsTable.vue';
import CatalogEntryTable from '@/components/catalog/CatalogEntryTable.vue';
import SkillProposalsList from '@/components/catalog/SkillProposalsList.vue';
import { useAdminCountsStore } from '@/stores/adminCounts';

const { t } = useI18n();
const tab = ref('study-paths');
const pending = ref(0);
const adminCounts = useAdminCountsStore();

/** Proposta decisa: aggiorna il contatore della scheda e quello del menu admin. */
function onProposalsChanged(count: number) {
  pending.value = count;
  void adminCounts.refresh();
}

onMounted(async () => {
  try {
    pending.value = (await adminCountProposals()).count;
  } catch {
    // Il contatore è solo un aiuto: se non arriva, la scheda Proposte funziona lo stesso.
  }
});
</script>

<template>
  <section class="catalogs">
    <h1>{{ t('admin.catalogs.title') }}</h1>
    <p class="intro">{{ t('admin.catalogs.intro') }}</p>

    <Tabs v-model:value="tab" class="nido-tabs">
      <TabList>
        <Tab value="study-paths">{{ t('admin.catalogs.tabs.studyPaths') }}</Tab>
        <Tab value="skill-areas">{{ t('admin.catalogs.tabs.areas') }}</Tab>
        <Tab value="skills">{{ t('admin.catalogs.tabs.skills') }}</Tab>
        <Tab value="proposals">
          <span class="tab-label">
            {{ t('admin.catalogs.tabs.proposals') }}
            <Badge
              v-if="pending > 0"
              :value="pending"
              severity="warn"
              :aria-label="t('admin.catalogs.proposalsBadge', { count: pending })"
            />
          </span>
        </Tab>
      </TabList>
      <TabPanels>
        <!-- Ogni scheda si carica quando la si apre (v-if): niente richieste inutili. -->
        <TabPanel value="study-paths">
          <CatalogEntryTable v-if="tab === 'study-paths'" kind="study-paths" />
        </TabPanel>
        <TabPanel value="skill-areas">
          <CatalogEntryTable v-if="tab === 'skill-areas'" kind="skill-areas" />
        </TabPanel>
        <TabPanel value="skills">
          <AdminSkillsTable v-if="tab === 'skills'" />
        </TabPanel>
        <TabPanel value="proposals">
          <SkillProposalsList v-if="tab === 'proposals'" @changed="onProposalsChanged" />
        </TabPanel>
      </TabPanels>
    </Tabs>
  </section>
</template>

<style scoped>
.catalogs {
  padding: 1.5rem 1rem;
  max-width: 64rem;
  margin: 0 auto;
}
h1 {
  margin: 0 0 0.5rem;
  font-size: var(--nido-fs-xl);
}
.intro {
  margin: 0 0 1rem;
  color: var(--p-text-muted-color);
}
.tab-label {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
