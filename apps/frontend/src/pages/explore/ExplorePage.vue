<script setup lang="ts">
// U2b · Esplora (RF-13; le schede Progetti e Ruoli arrivano con RF-14).
// Lo stato sta tutto nel link: questa pagina legge `route.query` e, quando l'utente cambia qualcosa, scrive un link nuovo.
import Button from 'primevue/button';
import Drawer from 'primevue/drawer';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import MultiSelect from 'primevue/multiselect';
import Paginator, { type PageState } from 'primevue/paginator';
import Select from 'primevue/select';
import Skeleton from 'primevue/skeleton';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import Tag from 'primevue/tag';
import ToggleSwitch from 'primevue/toggleswitch';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { listSkills, listStudyPaths, type Skill, type StudyPath } from '@/api/catalog';
import { searchPeople, type PersonResult } from '@/api/search';
import UserChip from '@/components/UserChip.vue';
import {
  AVAILABILITIES,
  MAX_QUERY_LENGTH,
  MAX_SKILLS,
  SKILL_LEVELS,
  readExploreQuery,
  toExploreQuery,
  type ExploreState,
  type ExploreTab,
  type PeopleFilters,
} from './explore-query';
import { changeFilters, usePeopleSearch } from './people-search';

const PAGE_SIZE = 20;
const TYPING_DELAY_MS = 300;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

/** Stato letto dal link: ricaricare la pagina o tornare indietro dà gli stessi filtri. */
const state = computed(() => readExploreQuery(route.query));

/**
 * Filtri, scheda e pagina: `push`, così il tasto indietro torna al passo prima.
 * Testo scritto: `replace`, altrimenti ogni parola sarebbe un passo della cronologia.
 */
function go(next: ExploreState, mode: 'push' | 'replace' = 'push') {
  void router[mode]({ name: 'explore', query: toExploreQuery(next) });
}

function setTab(tab: string | number) {
  go({ ...state.value, tab: tab as ExploreTab });
}

function setFilters(patch: Partial<PeopleFilters>) {
  go({ ...state.value, people: changeFilters(state.value.people, patch) });
}

// ─── Campo di ricerca: aggiorna il link 300 ms dopo l'ultimo tasto ───

const text = ref(state.value.q);
let typingTimer: ReturnType<typeof setTimeout> | undefined;
watch(text, (value) => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    const q = value.trim().slice(0, MAX_QUERY_LENGTH);
    if (q !== state.value.q) go({ ...state.value, q, people: changeFilters(state.value.people, {}) }, 'replace');
  }, TYPING_DELAY_MS);
});
// Indietro / avanti o link aperto: il campo mostra il testo del link.
watch(
  () => state.value.q,
  (q) => {
    if (q !== text.value.trim()) text.value = q;
  },
);

// ─── Scheda Persone ───

const people = usePeopleSearch(searchPeople);
const { items, total, loading, failed } = people;
const isPeople = computed(() => state.value.tab === 'persone');

watch(
  state,
  (s) => {
    if (s.tab === 'persone') void people.load(s.q, s.people);
  },
  { immediate: true },
);

const firstIndex = computed(() => (state.value.people.page - 1) * PAGE_SIZE);
const resultsText = computed(() => t('explore.people.results', total.value));

function onPage(event: PageState) {
  setFilters({ page: event.page + 1 });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function retry() {
  void people.load(state.value.q, state.value.people);
}

// ─── Opzioni dei filtri (catalogo di RF-05) ───

const skills = ref<Skill[]>([]);
const studyPaths = ref<StudyPath[]>([]);
const catalogFailed = ref(false);
let catalogLoaded = false;

async function loadCatalog() {
  if (catalogLoaded) return;
  catalogLoaded = true;
  try {
    [skills.value, studyPaths.value] = await Promise.all([listSkills(), listStudyPaths()]);
  } catch {
    catalogFailed.value = true;
    catalogLoaded = false;
  }
}
watch(isPeople, (yes) => yes && void loadCatalog(), { immediate: true });

const levelOptions = computed(() => SKILL_LEVELS.map((value) => ({ value, label: t(`skillLevel.${value}`) })));
const availabilityOptions = computed(() => [
  { value: null, label: t('explore.filters.anyAvailability') },
  ...AVAILABILITIES.map((value) => ({ value, label: t(`availability.${value}`) })),
]);
const studyPathOptions = computed(() => [
  { id: null, name: t('explore.filters.anyStudyPath') },
  ...studyPaths.value.map((p) => ({ id: p.id, name: p.name })),
]);

/** Quanti filtri sono attivi (per il bottone su mobile). */
const activeFilters = computed(() => {
  const p = state.value.people;
  return [p.skillIds.length > 0, p.minLevel, p.availability, p.studyPathId, p.onlyTeachers].filter(Boolean).length;
});

function resetFilters() {
  setFilters({ skillIds: [], minLevel: null, availability: null, studyPathId: null, onlyTeachers: false });
}

// ─── Mobile: i filtri si aprono in un pannello dal basso ───

const mobile = ref(false);
const filtersOpen = ref(false);
/** Il Drawer in basso di PrimeVue è alto 10rem: qui si adatta ai filtri, al massimo 85% dello schermo. */
const drawerStyle = { height: 'auto', maxHeight: '85vh' };
const media = typeof window !== 'undefined' ? window.matchMedia('(max-width: 48rem)') : null;
const syncMedia = () => (mobile.value = media?.matches ?? false);
onMounted(() => {
  syncMedia();
  media?.addEventListener('change', syncMedia);
});
onBeforeUnmount(() => {
  media?.removeEventListener('change', syncMedia);
  clearTimeout(typingTimer);
});

// ─── Card ───

const subtitle = (person: PersonResult) =>
  [person.studyPath?.name, t(`availability.${person.availability}`)].filter(Boolean).join(' · ');
</script>

<template>
  <section class="explore">
    <h1 class="title">{{ t('explore.title') }}</h1>

    <div class="search-row">
      <label for="explore-search" class="sr-only">{{ t('explore.searchLabel') }}</label>
      <IconField class="search">
        <InputIcon>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2" />
            <path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </InputIcon>
        <InputText
          id="explore-search"
          v-model="text"
          type="search"
          :maxlength="MAX_QUERY_LENGTH"
          :placeholder="t('explore.searchPlaceholder')"
          fluid
        />
      </IconField>
      <Button
        v-if="isPeople && mobile"
        :label="activeFilters ? t('explore.filters.openWithCount', { count: activeFilters }) : t('explore.filters.open')"
        severity="secondary"
        aria-controls="explore-filters"
        :aria-expanded="filtersOpen"
        @click="filtersOpen = true"
      />
    </div>

    <Tabs :value="state.tab" @update:value="setTab">
      <TabList>
        <Tab value="progetti">{{ t('explore.tabs.projects') }}</Tab>
        <Tab value="ruoli">{{ t('explore.tabs.roles') }}</Tab>
        <Tab value="persone">{{ t('explore.tabs.people') }}</Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="progetti">
          <p class="coming-soon">{{ t('explore.comingSoon') }}</p>
        </TabPanel>
        <TabPanel value="ruoli">
          <p class="coming-soon">{{ t('explore.comingSoon') }}</p>
        </TabPanel>

        <TabPanel value="persone">
          <div class="people-layout">
            <!-- Filtri: a lato su desktop, in un pannello dal basso su mobile (stesso contenuto). -->
            <component
              :is="mobile ? Drawer : 'aside'"
              v-bind="mobile ? { visible: filtersOpen, position: 'bottom', header: t('explore.filters.title'), style: drawerStyle } : { class: 'filters' }"
              id="explore-filters"
              :aria-label="t('explore.filters.title')"
              @update:visible="(v: boolean) => (filtersOpen = v)"
            >
              <div class="filters-body">
                <Message v-if="catalogFailed" severity="warn" :closable="false">{{ t('explore.filters.catalogFailed') }}</Message>

                <div class="field">
                  <label for="filter-skills">{{ t('explore.filters.skills') }}</label>
                  <MultiSelect
                    input-id="filter-skills"
                    :model-value="state.people.skillIds"
                    :options="skills"
                    option-label="name"
                    option-value="id"
                    :placeholder="t('explore.filters.skillsPlaceholder')"
                    :selection-limit="MAX_SKILLS"
                    :max-selected-labels="2"
                    filter
                    display="chip"
                    aria-describedby="filter-skills-hint"
                    fluid
                    @update:model-value="(ids: string[]) => setFilters({ skillIds: ids })"
                  />
                  <small id="filter-skills-hint">{{ t('explore.filters.skillsHint') }}</small>
                </div>

                <div class="field">
                  <label for="filter-level">{{ t('explore.filters.minLevel') }}</label>
                  <Select
                    input-id="filter-level"
                    :model-value="state.people.minLevel"
                    :options="levelOptions"
                    option-label="label"
                    option-value="value"
                    :placeholder="t('skillLevel.ANY')"
                    show-clear
                    aria-describedby="filter-level-hint"
                    fluid
                    @update:model-value="(v: PeopleFilters['minLevel']) => setFilters({ minLevel: v ?? null })"
                  />
                  <small id="filter-level-hint">{{ t('explore.filters.minLevelHint') }}</small>
                </div>

                <div class="field">
                  <label for="filter-availability">{{ t('explore.filters.availability') }}</label>
                  <Select
                    input-id="filter-availability"
                    :model-value="state.people.availability"
                    :options="availabilityOptions"
                    option-label="label"
                    option-value="value"
                    fluid
                    @update:model-value="(v: PeopleFilters['availability']) => setFilters({ availability: v ?? null })"
                  />
                </div>

                <div class="field">
                  <label for="filter-study-path">{{ t('explore.filters.studyPath') }}</label>
                  <Select
                    input-id="filter-study-path"
                    :model-value="state.people.studyPathId"
                    :options="studyPathOptions"
                    option-label="name"
                    option-value="id"
                    filter
                    fluid
                    @update:model-value="(v: string | null) => setFilters({ studyPathId: v ?? null })"
                  />
                </div>

                <div class="field switch">
                  <ToggleSwitch
                    input-id="filter-teachers"
                    :model-value="state.people.onlyTeachers"
                    @update:model-value="(v: boolean) => setFilters({ onlyTeachers: v })"
                  />
                  <label for="filter-teachers">{{ t('explore.filters.onlyTeachers') }}</label>
                </div>

                <div class="filter-actions">
                  <Button
                    :label="t('explore.filters.reset')"
                    severity="secondary"
                    text
                    :disabled="activeFilters === 0"
                    @click="resetFilters"
                  />
                  <Button v-if="mobile" :label="t('explore.filters.showResults')" @click="filtersOpen = false" />
                </div>
              </div>
            </component>

            <div class="results">
              <p class="count" aria-live="polite">
                <template v-if="loading">{{ t('explore.people.loading') }}</template>
                <template v-else-if="!failed">{{ resultsText }}</template>
              </p>

              <div v-if="failed" class="status">
                <Message severity="error" :closable="false">{{ t('explore.people.loadFailed') }}</Message>
                <Button :label="t('explore.people.retry')" severity="secondary" @click="retry" />
              </div>

              <div v-else-if="loading && items.length === 0" class="list" aria-busy="true">
                <div v-for="n in 3" :key="n" class="card">
                  <Skeleton shape="circle" size="2.5rem" />
                  <Skeleton width="60%" />
                  <Skeleton width="80%" />
                </div>
              </div>

              <div v-else-if="items.length === 0" class="empty">
                <p>{{ t('explore.people.empty') }}</p>
                <p v-if="activeFilters" class="hint">{{ t('explore.people.emptyHint') }}</p>
                <Button v-if="activeFilters" :label="t('explore.filters.reset')" severity="secondary" @click="resetFilters" />
              </div>

              <ul v-else class="list" :aria-busy="loading">
                <li v-for="person in items" :key="person.id" class="card">
                  <UserChip :user="person" :subtitle="subtitle(person)" />
                  <ul v-if="person.skills.length" class="skills">
                    <li v-for="skill in person.skills" :key="skill.skillId">
                      <Tag :severity="skill.proven ? 'success' : 'secondary'">
                        <span v-if="skill.proven" aria-hidden="true">✓</span>
                        {{ t('explore.people.skill', { skill: skill.name, level: t(`skillLevel.${skill.level}`) }) }}
                        <span v-if="skill.proven" class="sr-only">({{ t('explore.people.proven') }})</span>
                      </Tag>
                    </li>
                  </ul>
                  <ul
                    v-if="person.proofThumbnails.length"
                    class="thumbnails"
                    :aria-label="t('explore.people.proofs', { name: `${person.firstName} ${person.lastName}` })"
                  >
                    <li v-for="proof in person.proofThumbnails" :key="proof.id">
                      <img :src="proof.imageUrl" alt="" loading="lazy" width="56" height="56">
                    </li>
                  </ul>
                </li>
              </ul>

              <Paginator
                v-if="total > PAGE_SIZE"
                :rows="PAGE_SIZE"
                :total-records="total"
                :first="firstIndex"
                :aria-label="t('explore.people.pages')"
                @page="onPage"
              />
            </div>
          </div>
        </TabPanel>
      </TabPanels>
    </Tabs>
  </section>
</template>

<style scoped>
.explore {
  max-width: 64rem;
  margin: 0 auto;
  padding: 1rem;
}
.title {
  margin: 0 0 1rem;
  font-size: 1.6rem;
}
.search-row {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1rem;
}
.search {
  flex: 1;
}
.coming-soon {
  color: var(--p-text-muted-color);
  padding: 2rem 0;
  text-align: center;
}
.people-layout {
  display: grid;
  grid-template-columns: 16rem 1fr;
  gap: 1.5rem;
  align-items: start;
}
.filters {
  position: sticky;
  top: 1rem;
}
.filters-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.field label {
  font-weight: 600;
}
.field small {
  color: var(--p-text-muted-color);
}
.field.switch {
  flex-direction: row;
  align-items: center;
  gap: 0.6rem;
}
.filter-actions {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}
.count {
  margin: 0 0 0.75rem;
  color: var(--p-text-muted-color);
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 1rem;
}
.skills,
.thumbnails {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.thumbnails img {
  display: block;
  width: 3.5rem;
  height: 3.5rem;
  object-fit: cover;
  border-radius: 0.5rem;
}
.status,
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2rem 1rem;
  text-align: center;
}
.empty p {
  margin: 0;
}
.hint {
  color: var(--p-text-muted-color);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
@media (max-width: 48rem) {
  .people-layout {
    grid-template-columns: 1fr;
  }
}
</style>
