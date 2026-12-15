<script setup lang="ts">
// U2b · Esplora (RF-13 Persone, RF-14 Progetti e Ruoli aperti), come nei frame 02–04 del file Figma.
// Lo stato sta tutto nel link: la pagina legge `route.query` e, quando l'utente cambia qualcosa, scrive un link nuovo.
import Button from 'primevue/button';
import Drawer from 'primevue/drawer';
import Listbox from 'primevue/listbox';
import Message from 'primevue/message';
import MultiSelect from 'primevue/multiselect';
import Paginator, { type PageState } from 'primevue/paginator';
import Popover from 'primevue/popover';
import Select from 'primevue/select';
import Skeleton from 'primevue/skeleton';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import Tabs from 'primevue/tabs';
import ToggleSwitch from 'primevue/toggleswitch';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import filterIcon from '@/assets/icons/filter.svg';
import searchIcon from '@/assets/icons/search.svg';
import { listSkillAreas, listSkills, listStudyPaths, type Skill, type SkillArea, type StudyPath } from '@/api/catalog';
import { searchPeople, searchProjects, searchRoles, type RoleResult } from '@/api/search';
import ExploreChip from '@/components/explore/ExploreChip.vue';
import PersonResultCard from '@/components/explore/PersonResultCard.vue';
import ProjectThumbCard from '@/components/explore/ProjectThumbCard.vue';
import RoleResultCard from '@/components/explore/RoleResultCard.vue';
import ApplyDialog from '@/components/requests/ApplyDialog.vue';
import { useAuthStore } from '@/stores/auth';
import {
  AVAILABILITIES,
  MAX_QUERY_LENGTH,
  MAX_SKILLS,
  PROJECT_STATUSES,
  SKILL_LEVELS,
  readExploreQuery,
  toExploreQuery,
  type ExploreState,
  type ExploreTab,
  type PeopleFilters,
  type ProjectFilters,
  type RoleFilters,
} from './explore-query';
import { changeFilters, useSearch } from './use-search';

const PAGE_SIZE = 20;
const TYPING_DELAY_MS = 300;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const isAdmin = computed(() => auth.user?.role === 'ADMIN');

/** Stato letto dal link: ricaricare la pagina o tornare indietro dà gli stessi filtri. */
const state = computed(() => readExploreQuery(route.query));
const tab = computed(() => state.value.tab);

/**
 * Filtri, scheda e pagina: `push`, così il tasto indietro torna al passo prima.
 * Testo scritto: `replace`, altrimenti ogni parola sarebbe un passo della cronologia.
 */
function go(next: ExploreState, mode: 'push' | 'replace' = 'push') {
  void router[mode]({ name: 'explore', query: toExploreQuery(next) });
}

function setTab(value: string | number) {
  closeMenu();
  go({ ...state.value, tab: value as ExploreTab });
}

function setPeople(patch: Partial<PeopleFilters>) {
  go({ ...state.value, people: changeFilters(state.value.people, patch) });
}
function setProjects(patch: Partial<ProjectFilters>) {
  go({ ...state.value, projects: changeFilters(state.value.projects, patch) });
}
function setRoles(patch: Partial<RoleFilters>) {
  go({ ...state.value, roles: changeFilters(state.value.roles, patch) });
}

/** I filtri della scheda aperta (competenze e pagina ci sono in tutte e tre). */
const current = computed(() =>
  tab.value === 'persone' ? state.value.people : tab.value === 'progetti' ? state.value.projects : state.value.roles,
);
function setCurrent(patch: { skillIds?: string[]; page?: number }) {
  if (tab.value === 'persone') setPeople(patch);
  else if (tab.value === 'progetti') setProjects(patch);
  else setRoles(patch);
}

// ─── Campo di ricerca: aggiorna il link 300 ms dopo l'ultimo tasto ───

const text = ref(state.value.q);
let typingTimer: ReturnType<typeof setTimeout> | undefined;
watch(text, (value) => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    const q = value.trim().slice(0, MAX_QUERY_LENGTH);
    if (q === state.value.q) return;
    const s = state.value;
    // Testo nuovo: tutte le schede tornano a pagina 1.
    go(
      {
        ...s,
        q,
        people: changeFilters(s.people, {}),
        projects: changeFilters(s.projects, {}),
        roles: changeFilters(s.roles, {}),
      },
      'replace',
    );
  }, TYPING_DELAY_MS);
});
// Indietro / avanti o link aperto: il campo mostra il testo del link.
watch(
  () => state.value.q,
  (q) => {
    if (q !== text.value.trim()) text.value = q;
  },
);

// ─── Ricerche: parte solo quella della scheda aperta ───

const people = useSearch(searchPeople);
const projects = useSearch(searchProjects);
const roles = useSearch(searchRoles);
const { items: peopleItems } = people;
const { items: projectItems } = projects;
const { items: roleItems } = roles;

function load() {
  const s = state.value;
  if (s.tab === 'persone') void people.load(s.q, s.people);
  else if (s.tab === 'progetti') void projects.load(s.q, s.projects);
  else void roles.load(s.q, s.roles);
}
watch(state, load, { immediate: true });

const active = computed(() => (tab.value === 'persone' ? people : tab.value === 'progetti' ? projects : roles));
const loading = computed(() => active.value.loading.value);
const failed = computed(() => active.value.failed.value);
const total = computed(() => active.value.total.value);
const empty = computed(() => active.value.items.value.length === 0);

const TEXTS = {
  persone: 'explore.people',
  progetti: 'explore.projects',
  ruoli: 'explore.roles',
} as const;
const resultsText = computed(() => t(`${TEXTS[tab.value]}.results`, total.value));

function onPage(event: PageState) {
  setCurrent({ page: event.page + 1 });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── Opzioni dei filtri (catalogo di RF-05) ───

const skills = ref<Skill[]>([]);
const areas = ref<SkillArea[]>([]);
const studyPaths = ref<StudyPath[]>([]);
const catalogFailed = ref(false);

onMounted(async () => {
  try {
    [skills.value, areas.value, studyPaths.value] = await Promise.all([listSkills(), listSkillAreas(), listStudyPaths()]);
  } catch {
    catalogFailed.value = true;
  }
});

const levelOptions = computed(() => [
  { value: null, label: t('explore.filters.anyLevel') },
  ...SKILL_LEVELS.map((value) => ({ value, label: t(`skillLevel.${value}`) })),
]);
const availabilityOptions = computed(() => [
  { value: null, label: t('explore.filters.anyAvailability') },
  ...AVAILABILITIES.map((value) => ({ value, label: t(`availability.${value}`) })),
]);
const statusOptions = computed(() => [
  { value: null, label: t('explore.filters.notConcluded') },
  ...PROJECT_STATUSES.map((value) => ({ value, label: t(`projectStatus.${value}`) })),
]);
const areaOptions = computed(() => [{ id: null, name: t('explore.filters.anyArea') }, ...areas.value]);
const studyPathOptions = computed(() => [{ id: null, name: t('explore.filters.anyStudyPath') }, ...studyPaths.value]);

const nameOf = (list: { id: string | null; name: string }[], id: string | null) => list.find((x) => x.id === id)?.name ?? '';
/** Etichetta di una pillola: "Area" se vuota, "Area: Design" se scelta. */
const chipLabel = (label: string, value: string | null | false) =>
  value ? t('explore.filters.withValue', { label, value }) : label;

// ─── Pillole (design Figma: barra orizzontale) e loro pannelli ───

type MenuKey = 'skills' | 'level' | 'area' | 'status' | 'studyPath';
const menu = ref<InstanceType<typeof Popover> | null>(null);
const menuKey = ref<MenuKey | null>(null);

function openMenu(key: MenuKey, event: MouseEvent) {
  if (menuKey.value === key) {
    closeMenu();
    return;
  }
  const target = event.currentTarget as HTMLElement;
  menu.value?.hide();
  menuKey.value = key;
  // Il pannello si apre sotto la pillola cliccata.
  requestAnimationFrame(() => menu.value?.show(event, target));
}
function closeMenu() {
  menu.value?.hide();
  menuKey.value = null;
}
/** Scelta singola: si applica e il pannello si chiude. */
function pick(apply: () => void) {
  apply();
  closeMenu();
}

const skillsChipLabel = computed(() =>
  current.value.skillIds.length
    ? t('explore.filters.skillsCount', { count: current.value.skillIds.length })
    : t('explore.filters.skills'),
);

/** Quanti filtri sono attivi nella scheda aperta (badge sul bottone dei filtri). */
const activeCount = computed(() => {
  const s = state.value;
  if (s.tab === 'persone') {
    const p = s.people;
    return [p.skillIds.length > 0, p.minLevel, p.availability, p.studyPathId, p.onlyTeachers].filter(Boolean).length;
  }
  if (s.tab === 'progetti') {
    const p = s.projects;
    return [p.skillIds.length > 0, p.areaId, p.status, p.onlyOpenRoles].filter(Boolean).length;
  }
  const r = s.roles;
  return [r.skillIds.length > 0, r.areaId, r.myLevel, r.fitsMe].filter(Boolean).length;
});

function resetFilters() {
  closeMenu();
  if (tab.value === 'persone') setPeople({ skillIds: [], minLevel: null, availability: null, studyPathId: null, onlyTeachers: false });
  else if (tab.value === 'progetti') setProjects({ skillIds: [], areaId: null, status: null, onlyOpenRoles: false });
  else setRoles({ skillIds: [], areaId: null, myLevel: null, fitsMe: false });
}

// ─── Tutti i filtri: pannello dal basso su mobile, a destra su desktop ───

const filtersOpen = ref(false);
const mobile = ref(false);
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
/** Il Drawer in basso di PrimeVue è alto 10rem: qui si adatta ai filtri, al massimo 85% dello schermo. */
const drawerStyle = computed(() => (mobile.value ? { height: 'auto', maxHeight: '85vh' } : { width: '24rem' }));

// ─── Candidatura dalla scheda Ruoli (modale di RF-10) ───

const applyOpen = ref(false);
const applyRole = ref<RoleResult | null>(null);
const notice = ref('');

function openApply(role: RoleResult) {
  applyRole.value = role;
  applyOpen.value = true;
}
/** Candidatura inviata: sulla card compare "Candidatura inviata" al posto di Candidati. */
function onApplied() {
  const role = applyRole.value;
  if (!role) return;
  const item = roleItems.value.find((r) => r.id === role.id);
  if (item) Object.assign(item, { applied: true, canApply: false });
  notice.value = t('explore.roles.appliedNotice', { role: role.title });
}
</script>

<template>
  <section class="explore">
    <h1 class="title">{{ t('explore.title') }}</h1>

    <div class="search-row">
      <label class="search">
        <span class="sr-only">{{ t('explore.searchLabel') }}</span>
        <img :src="searchIcon" alt="" width="18" height="18">
        <input v-model="text" type="search" :maxlength="MAX_QUERY_LENGTH" :placeholder="t('explore.searchPlaceholder')">
      </label>
      <button
        type="button"
        class="filter-button"
        :aria-label="activeCount ? t('explore.filters.openWithCount', { count: activeCount }) : t('explore.filters.openFilters')"
        aria-controls="explore-filters"
        :aria-expanded="filtersOpen"
        @click="filtersOpen = true"
      >
        <img :src="filterIcon" alt="" width="16" height="16">
        <span v-if="activeCount" class="badge" aria-hidden="true">{{ activeCount }}</span>
      </button>
    </div>

    <Tabs :value="tab" class="tabs" @update:value="setTab">
      <TabList>
        <Tab value="progetti">{{ t('explore.tabs.projects') }}</Tab>
        <Tab value="ruoli">{{ t('explore.tabs.roles') }}</Tab>
        <Tab value="persone">{{ t('explore.tabs.people') }}</Tab>
      </TabList>
    </Tabs>

    <!-- Pillole dei filtri della scheda aperta: si scorrono in orizzontale. -->
    <div class="chips" role="group" :aria-label="t('explore.filters.title')">
      <template v-if="tab === 'progetti'">
        <ExploreChip
          kind="toggle"
          :label="t('explore.filters.onlyOpenRoles')"
          :active="state.projects.onlyOpenRoles"
          @click="setProjects({ onlyOpenRoles: !state.projects.onlyOpenRoles })"
        />
        <ExploreChip
          kind="menu"
          :label="chipLabel(t('explore.filters.area'), state.projects.areaId && nameOf(areaOptions, state.projects.areaId))"
          :active="Boolean(state.projects.areaId)"
          :expanded="menuKey === 'area'"
          controls="explore-menu"
          @click="openMenu('area', $event)"
        />
        <ExploreChip
          kind="menu"
          :label="chipLabel(t('explore.filters.status'), state.projects.status && t(`projectStatus.${state.projects.status}`))"
          :active="Boolean(state.projects.status)"
          :expanded="menuKey === 'status'"
          controls="explore-menu"
          @click="openMenu('status', $event)"
        />
        <ExploreChip
          kind="menu"
          :label="skillsChipLabel"
          :active="current.skillIds.length > 0"
          :expanded="menuKey === 'skills'"
          controls="explore-menu"
          @click="openMenu('skills', $event)"
        />
      </template>

      <template v-else-if="tab === 'ruoli'">
        <ExploreChip
          v-if="!isAdmin"
          kind="toggle"
          :label="t('explore.filters.fitsMe')"
          :active="state.roles.fitsMe"
          @click="setRoles({ fitsMe: !state.roles.fitsMe })"
        />
        <ExploreChip
          kind="menu"
          :label="skillsChipLabel"
          :active="current.skillIds.length > 0"
          :expanded="menuKey === 'skills'"
          controls="explore-menu"
          @click="openMenu('skills', $event)"
        />
        <ExploreChip
          kind="menu"
          :label="chipLabel(t('explore.filters.myLevel'), state.roles.myLevel && t(`skillLevel.${state.roles.myLevel}`))"
          :active="Boolean(state.roles.myLevel)"
          :expanded="menuKey === 'level'"
          controls="explore-menu"
          @click="openMenu('level', $event)"
        />
        <ExploreChip
          kind="menu"
          :label="chipLabel(t('explore.filters.area'), state.roles.areaId && nameOf(areaOptions, state.roles.areaId))"
          :active="Boolean(state.roles.areaId)"
          :expanded="menuKey === 'area'"
          controls="explore-menu"
          @click="openMenu('area', $event)"
        />
      </template>

      <template v-else>
        <ExploreChip
          kind="toggle"
          :label="t('explore.filters.available')"
          :active="state.people.availability === 'DISPONIBILE'"
          @click="setPeople({ availability: state.people.availability === 'DISPONIBILE' ? null : 'DISPONIBILE' })"
        />
        <ExploreChip
          kind="menu"
          :label="skillsChipLabel"
          :active="current.skillIds.length > 0"
          :expanded="menuKey === 'skills'"
          controls="explore-menu"
          @click="openMenu('skills', $event)"
        />
        <ExploreChip
          kind="menu"
          :label="chipLabel(t('explore.filters.level'), state.people.minLevel && t(`skillLevel.${state.people.minLevel}`))"
          :active="Boolean(state.people.minLevel)"
          :expanded="menuKey === 'level'"
          controls="explore-menu"
          @click="openMenu('level', $event)"
        />
        <ExploreChip
          kind="toggle"
          :label="t('explore.filters.onlyTeachers')"
          :active="state.people.onlyTeachers"
          @click="setPeople({ onlyTeachers: !state.people.onlyTeachers })"
        />
        <ExploreChip
          kind="menu"
          :label="chipLabel(t('explore.filters.studyPath'), state.people.studyPathId && nameOf(studyPathOptions, state.people.studyPathId))"
          :active="Boolean(state.people.studyPathId)"
          :expanded="menuKey === 'studyPath'"
          controls="explore-menu"
          @click="openMenu('studyPath', $event)"
        />
      </template>
    </div>

    <!-- Pannello di una pillola. -->
    <Popover id="explore-menu" ref="menu" @hide="menuKey = null">
      <div class="menu">
        <template v-if="menuKey === 'skills'">
          <Listbox
            :model-value="current.skillIds"
            :options="skills"
            option-label="name"
            option-value="id"
            multiple
            filter
            :filter-placeholder="t('explore.filters.skillsSearch')"
            :aria-label="t('explore.filters.skills')"
            list-style="max-height: 16rem"
            @update:model-value="(ids: string[]) => setCurrent({ skillIds: ids.slice(0, MAX_SKILLS) })"
          />
          <small class="hint">{{ t('explore.filters.skillsHint') }}</small>
        </template>
        <template v-else-if="menuKey === 'level' && tab === 'persone'">
          <Listbox
            :model-value="state.people.minLevel"
            :options="levelOptions"
            option-label="label"
            option-value="value"
            :aria-label="t('explore.filters.minLevel')"
            @update:model-value="(v: PeopleFilters['minLevel']) => pick(() => setPeople({ minLevel: v ?? null }))"
          />
          <small class="hint">{{ t('explore.filters.minLevelHint') }}</small>
        </template>
        <template v-else-if="menuKey === 'level'">
          <Listbox
            :model-value="state.roles.myLevel"
            :options="levelOptions"
            option-label="label"
            option-value="value"
            :aria-label="t('explore.filters.myLevel')"
            @update:model-value="(v: RoleFilters['myLevel']) => pick(() => setRoles({ myLevel: v ?? null }))"
          />
          <small class="hint">{{ t('explore.filters.myLevelHint') }}</small>
        </template>
        <Listbox
          v-else-if="menuKey === 'area'"
          :model-value="tab === 'progetti' ? state.projects.areaId : state.roles.areaId"
          :options="areaOptions"
          option-label="name"
          option-value="id"
          :aria-label="t('explore.filters.area')"
          @update:model-value="(v: string | null) => pick(() => (tab === 'progetti' ? setProjects({ areaId: v ?? null }) : setRoles({ areaId: v ?? null })))"
        />
        <Listbox
          v-else-if="menuKey === 'status'"
          :model-value="state.projects.status"
          :options="statusOptions"
          option-label="label"
          option-value="value"
          :aria-label="t('explore.filters.status')"
          @update:model-value="(v: ProjectFilters['status']) => pick(() => setProjects({ status: v ?? null }))"
        />
        <Listbox
          v-else-if="menuKey === 'studyPath'"
          :model-value="state.people.studyPathId"
          :options="studyPathOptions"
          option-label="name"
          option-value="id"
          filter
          :aria-label="t('explore.filters.studyPath')"
          @update:model-value="(v: string | null) => pick(() => setPeople({ studyPathId: v ?? null }))"
        />
      </div>
    </Popover>

    <p class="count" aria-live="polite">
      <template v-if="loading">{{ t('explore.loading') }}</template>
      <template v-else-if="!failed">{{ resultsText }}</template>
    </p>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>

    <div v-if="failed" class="status">
      <Message severity="error" :closable="false">{{ t(`${TEXTS[tab]}.loadFailed`) }}</Message>
      <Button :label="t('explore.retry')" severity="secondary" @click="load" />
    </div>

    <div v-else-if="loading && empty" :class="tab === 'progetti' ? 'grid' : 'list'" aria-busy="true">
      <Skeleton v-for="n in 4" :key="n" :height="tab === 'progetti' ? '12rem' : '9rem'" border-radius="20px" />
    </div>

    <div v-else-if="empty" class="status">
      <p>{{ t(`${TEXTS[tab]}.empty`) }}</p>
      <template v-if="activeCount">
        <p class="hint">{{ t('explore.emptyHint') }}</p>
        <Button :label="t('explore.filters.reset')" severity="secondary" @click="resetFilters" />
      </template>
    </div>

    <ul v-else-if="tab === 'progetti'" class="grid" :aria-busy="loading">
      <li v-for="project in projectItems" :key="project.id">
        <ProjectThumbCard :project="project" />
      </li>
    </ul>
    <ul v-else-if="tab === 'ruoli'" class="list" :aria-busy="loading">
      <li v-for="role in roleItems" :key="role.id">
        <RoleResultCard :role="role" @apply="openApply" />
      </li>
    </ul>
    <ul v-else class="list" :aria-busy="loading">
      <li v-for="person in peopleItems" :key="person.id">
        <PersonResultCard :person="person" />
      </li>
    </ul>

    <Paginator
      v-if="!failed && total > PAGE_SIZE"
      :rows="PAGE_SIZE"
      :total-records="total"
      :first="(current.page - 1) * PAGE_SIZE"
      :aria-label="t('explore.pages')"
      @page="onPage"
    />

    <!-- Tutti i filtri della scheda aperta. -->
    <Drawer
      id="explore-filters"
      v-model:visible="filtersOpen"
      :position="mobile ? 'bottom' : 'right'"
      :header="t('explore.filters.title')"
      :style="drawerStyle"
    >
      <div class="filters-body">
        <Message v-if="catalogFailed" severity="warn" :closable="false">{{ t('explore.filters.catalogFailed') }}</Message>

        <div class="field">
          <label id="filter-skills-label" for="filter-skills">{{ t('explore.filters.skills') }}</label>
          <MultiSelect
            input-id="filter-skills"
            aria-labelledby="filter-skills-label"
            :model-value="current.skillIds"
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
            @update:model-value="(ids: string[]) => setCurrent({ skillIds: ids })"
          />
          <small id="filter-skills-hint">{{ t('explore.filters.skillsHint') }}</small>
        </div>

        <template v-if="tab === 'progetti'">
          <div class="field">
            <label for="filter-area">{{ t('explore.filters.area') }}</label>
            <Select
              input-id="filter-area"
              :model-value="state.projects.areaId"
              :options="areaOptions"
              option-label="name"
              option-value="id"
              fluid
              @update:model-value="(v: string | null) => setProjects({ areaId: v ?? null })"
            />
          </div>
          <div class="field">
            <label for="filter-status">{{ t('explore.filters.status') }}</label>
            <Select
              input-id="filter-status"
              :model-value="state.projects.status"
              :options="statusOptions"
              option-label="label"
              option-value="value"
              fluid
              @update:model-value="(v: ProjectFilters['status']) => setProjects({ status: v ?? null })"
            />
          </div>
          <div class="field switch">
            <ToggleSwitch
              input-id="filter-open-roles"
              :model-value="state.projects.onlyOpenRoles"
              @update:model-value="(v: boolean) => setProjects({ onlyOpenRoles: v })"
            />
            <label for="filter-open-roles">{{ t('explore.filters.onlyOpenRoles') }}</label>
          </div>
        </template>

        <template v-else-if="tab === 'ruoli'">
          <div class="field">
            <label for="filter-my-level">{{ t('explore.filters.myLevel') }}</label>
            <Select
              input-id="filter-my-level"
              :model-value="state.roles.myLevel"
              :options="levelOptions"
              option-label="label"
              option-value="value"
              aria-describedby="filter-my-level-hint"
              fluid
              @update:model-value="(v: RoleFilters['myLevel']) => setRoles({ myLevel: v ?? null })"
            />
            <small id="filter-my-level-hint">{{ t('explore.filters.myLevelHint') }}</small>
          </div>
          <div class="field">
            <label for="filter-role-area">{{ t('explore.filters.area') }}</label>
            <Select
              input-id="filter-role-area"
              :model-value="state.roles.areaId"
              :options="areaOptions"
              option-label="name"
              option-value="id"
              fluid
              @update:model-value="(v: string | null) => setRoles({ areaId: v ?? null })"
            />
          </div>
          <template v-if="!isAdmin">
            <div class="field switch">
              <ToggleSwitch
                input-id="filter-fits-me"
                :model-value="state.roles.fitsMe"
                aria-describedby="filter-fits-me-hint"
                @update:model-value="(v: boolean) => setRoles({ fitsMe: v })"
              />
              <label for="filter-fits-me">{{ t('explore.filters.fitsMe') }}</label>
            </div>
            <small id="filter-fits-me-hint" class="hint">{{ t('explore.filters.fitsMeHint') }}</small>
          </template>
        </template>

        <template v-else>
          <div class="field">
            <label for="filter-level">{{ t('explore.filters.minLevel') }}</label>
            <Select
              input-id="filter-level"
              :model-value="state.people.minLevel"
              :options="levelOptions"
              option-label="label"
              option-value="value"
              aria-describedby="filter-level-hint"
              fluid
              @update:model-value="(v: PeopleFilters['minLevel']) => setPeople({ minLevel: v ?? null })"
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
              @update:model-value="(v: PeopleFilters['availability']) => setPeople({ availability: v ?? null })"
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
              @update:model-value="(v: string | null) => setPeople({ studyPathId: v ?? null })"
            />
          </div>
          <div class="field switch">
            <ToggleSwitch
              input-id="filter-teachers"
              :model-value="state.people.onlyTeachers"
              @update:model-value="(v: boolean) => setPeople({ onlyTeachers: v })"
            />
            <label for="filter-teachers">{{ t('explore.filters.onlyTeachers') }}</label>
          </div>
        </template>

        <div class="filter-actions">
          <Button
            :label="t('explore.filters.reset')"
            severity="secondary"
            text
            :disabled="activeCount === 0"
            @click="resetFilters"
          />
          <Button :label="t('explore.filters.showResults')" @click="filtersOpen = false" />
        </div>
      </div>
    </Drawer>

    <ApplyDialog
      v-model:visible="applyOpen"
      :role="applyRole"
      :project-title="applyRole?.project.title ?? ''"
      @applied="onApplied"
    />
  </section>
</template>

<style scoped>
.explore {
  max-width: 64rem;
  margin: 0 auto;
  padding: 8px 16px 24px;
  color: var(--nido-text);
}
.title {
  margin: 0 0 12px;
  font-size: 22px;
  font-weight: 700;
}
.search-row {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
.search {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: 1px solid var(--nido-border);
  border-radius: var(--nido-radius-field);
  background: var(--nido-surface);
}
.search:focus-within {
  outline: 2px solid var(--nido-accent);
  outline-offset: 1px;
}
.search input {
  flex: 1;
  min-width: 0;
  padding: 11px 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--nido-text);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
}
.filter-button {
  position: relative;
  display: grid;
  place-items: center;
  padding: 0 12px;
  border: 1px solid var(--nido-border);
  border-radius: 12px;
  background: var(--nido-surface);
  cursor: pointer;
}
.filter-button:focus-visible {
  outline: 2px solid var(--nido-accent);
  outline-offset: 2px;
}
.badge {
  position: absolute;
  top: -6px;
  right: -6px;
  min-width: 18px;
  padding: 1px 5px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-accent);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  box-sizing: border-box;
}

/* Schede come il "segmented control" del design: fondo beige, scheda attiva bianca. */
.tabs :deep(.p-tablist),
.tabs :deep(.p-tablist *) {
  border-bottom: 0;
}
.tabs :deep(.p-tablist) {
  background: transparent;
}
/* Tre schede stanno sempre in una riga: niente frecce di scorrimento. */
.tabs :deep(.p-tablist-nav-button) {
  display: none;
}
.tabs :deep([role='tablist']) {
  display: flex;
  gap: 4px;
  padding: 4px;
  border: 0;
  border-radius: var(--nido-radius-field);
  background: var(--nido-muted-bg);
}
.tabs :deep([role='tablist'] > *) {
  display: flex;
  flex: 1;
  gap: 4px;
  border: 0;
  background: transparent;
}
.tabs :deep(.p-tab) {
  flex: 1;
  justify-content: center;
  padding: 8px 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--nido-text-muted);
  font-size: 13px;
  font-weight: 500;
}
.tabs :deep(.p-tab-active) {
  background: var(--nido-surface);
  color: var(--nido-text);
  font-weight: 600;
}
.tabs :deep(.p-tablist-active-bar) {
  display: none;
}

.chips {
  display: flex;
  gap: 6px;
  margin: 12px -16px 0;
  padding: 0 16px 12px;
  overflow-x: auto;
  scrollbar-width: none;
}
.menu {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 15rem;
  max-width: 20rem;
}
.hint,
.count {
  color: var(--nido-text-muted);
  font-size: 12px;
}
.count {
  margin: 0 0 12px;
}
.notice {
  margin: 0 0 12px;
  padding: 8px 12px;
  border-radius: 12px;
  background: var(--nido-violet-soft);
  color: var(--nido-violet);
  font-size: 13px;
}
.grid,
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
}
.grid {
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 13px;
}
.list {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
  gap: 10px;
}
.status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 32px 16px;
  text-align: center;
}
.status p {
  margin: 0;
}
.filters-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field label {
  font-weight: 600;
}
.field small {
  color: var(--nido-text-muted);
}
.field.switch {
  flex-direction: row;
  align-items: center;
  gap: 10px;
}
.filter-actions {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
@media (min-width: 48rem) {
  .grid {
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  }
}
</style>
