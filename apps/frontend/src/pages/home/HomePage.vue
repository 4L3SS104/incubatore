<script setup lang="ts">
// U2 · Home (RF-08): feed dei progetti dai più recenti, 10 alla volta con scroll infinito.
// Come i frame Figma 01 (mobile) e D1 (desktop, con la colonna laterale).
import Button from 'primevue/button';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import Skeleton from 'primevue/skeleton';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { getMyProfile, type Profile } from '@/api/profile';
import { getFeed } from '@/api/projects';
import { searchPeople, type PersonResult } from '@/api/search';
import { defaultExploreState } from '@/pages/explore/explore-query';
import AvailabilityDot from '@/components/AvailabilityDot.vue';
import { describeAvailability } from '@/components/profile/availability';
import ProjectCard from '@/components/projects/ProjectCard.vue';
import { useAuthStore } from '@/stores/auth';
import { useFeed } from './feed';
import { suggestedPeople, topSkills, wantedSkills } from './home-sidebar';

const { t } = useI18n();
const auth = useAuthStore();
const feed = useFeed((cursor) => getFeed(cursor));
const { items, done, loading, failed, lastLoaded } = feed;

const firstLoad = computed(() => loading.value && items.value.length === 0);
const canCreate = computed(() => auth.user?.role !== 'ADMIN');

/** RF-07: riga "Il tuo stato · Cambia" (non per l'admin). Se non si carica, la riga non compare. */
const me = ref<Profile | null>(null);
const myStatus = computed(() => (me.value ? describeAvailability(me.value, t) : ''));
// ─── Colonna laterale (desktop) ───

const initials = computed(() => `${auth.user?.firstName[0] ?? ''}${auth.user?.lastName[0] ?? ''}`.toUpperCase());
const myName = computed(() => (auth.user ? `${auth.user.firstName} ${auth.user.lastName}` : ''));
/** "Competenze più cercate": dai ruoli aperti dei progetti caricati; il link apre Esplora › Ruoli già filtrata. */
const skills = computed(() => topSkills(items.value));
/** "Persone che potrebbero servirti": la competenza più richiesta dai miei progetti aperti, poi la ricerca di RF-13. */
const people = ref<PersonResult[]>([]);
const peopleSkill = ref<string | null>(null);
watch(
  () => (auth.user ? wantedSkills(items.value, auth.user.id)[0] ?? null : null),
  async (skillId) => {
    if (!skillId || skillId === peopleSkill.value || !canCreate.value) return;
    peopleSkill.value = skillId;
    try {
      const page = await searchPeople('', { ...defaultExploreState().people, skillIds: [skillId] });
      people.value = suggestedPeople(page.items, auth.user!.id);
    } catch {
      people.value = [];
    }
  },
);
const personName = (p: PersonResult) => `${p.firstName} ${p.lastName}`;
const personInitials = (p: PersonResult) => `${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`.toUpperCase();
const personSkill = (p: PersonResult) =>
  p.skills[0] ? t('explore.people.skill', { skill: p.skills[0].name, level: t(`skillLevel.${p.skills[0].level}`) }) : '';

/** Annuncio per il lettore di schermo quando arrivano altri progetti (non al primo caricamento). */
const announcement = ref('');
watch(lastLoaded, (count) => {
  if (items.value.length > count && count > 0) announcement.value = t('home.loadedMore', { count });
});

const sentinel = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;

const MARGIN = 600;

/** La sentinella è vicina al fondo dello schermo? */
function nearBottom(): boolean {
  const top = sentinel.value?.getBoundingClientRect().top;
  return top !== undefined && top < window.innerHeight + MARGIN;
}

/**
 * Carica finché la sentinella resta visibile: l'observer avvisa solo quando la visibilità cambia,
 * quindi con schermi alti o pagine corte servirebbe uno scroll che non può esserci.
 */
async function fill() {
  do {
    await feed.loadMore();
  } while (!done.value && !failed.value && nearBottom());
}

onMounted(async () => {
  if (canCreate.value) getMyProfile().then((p) => (me.value = p), () => undefined);
  await fill();
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting) && !failed.value && !loading.value) void fill();
    },
    { rootMargin: `${MARGIN}px 0px` },
  );
  if (sentinel.value) observer.observe(sentinel.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <section class="home">
    <h1 class="sr-only">{{ t('home.title') }}</h1>
    <div class="layout">
      <aside class="side" :aria-label="t('home.sidebar.label')">
        <!-- Il tuo stato (RF-07): su mobile sopra il feed, su desktop nella colonna. -->
        <div v-if="me" class="box me-box">
          <div class="me">
            <span class="avatar big" aria-hidden="true">
              <img v-if="auth.user?.avatarUrl" :src="auth.user.avatarUrl" alt="">
              <template v-else>{{ initials }}</template>
              <AvailabilityDot class="dot" :value="me.availability" />
            </span>
            <span class="me-text">
              <strong class="desktop-only">{{ myName }}</strong>
              <span class="mobile-only label">{{ t('home.myStatus') }}</span>
              <span class="availability" :class="me.availability">{{ myStatus }}</span>
            </span>
            <RouterLink :to="{ name: 'profile-edit', hash: '#disponibilita' }" class="change mobile-only">
              {{ t(me.availability === 'DA_AGGIORNARE' ? 'profile.status.set' : 'profile.status.change') }}
            </RouterLink>
          </div>
          <RouterLink :to="{ name: 'profile-edit', hash: '#disponibilita' }" class="update desktop-only">
            {{ t('home.sidebar.updateAvailability') }}
          </RouterLink>
        </div>

        <div v-if="people.length" class="box extra">
          <h2>{{ t('home.sidebar.peopleTitle') }}</h2>
          <p class="hint">{{ t('home.sidebar.peopleHint') }}</p>
          <ul class="people">
            <li v-for="p in people" :key="p.id">
              <span class="avatar" aria-hidden="true">
                <img v-if="p.avatarUrl" :src="p.avatarUrl" alt="">
                <template v-else>{{ personInitials(p) }}</template>
                <AvailabilityDot class="dot" :value="p.availability" />
              </span>
              <span class="person">
                <strong>{{ p.firstName }} {{ p.lastName }}</strong>
                <span class="hint">{{ personSkill(p) }}</span>
              </span>
              <RouterLink :to="{ name: 'user-profile', params: { id: p.id } }" :aria-label="t('home.sidebar.profileOf', { name: personName(p) })">
                {{ t('home.sidebar.profile') }}
              </RouterLink>
            </li>
          </ul>
        </div>

        <div v-if="skills.length" class="box extra">
          <h2>{{ t('home.sidebar.skillsTitle') }}</h2>
          <ul class="skills">
            <li v-for="s in skills" :key="s.skillId">
              <RouterLink :to="{ name: 'explore', query: { scheda: 'ruoli', competenze: s.skillId } }">
                {{ t('home.sidebar.skillCount', { skill: s.name, count: s.count }) }}
              </RouterLink>
            </li>
          </ul>
        </div>
      </aside>

      <div class="feed">
        <div v-if="firstLoad" class="list" aria-busy="true">
          <div v-for="n in 3" :key="n" class="skeleton">
            <Skeleton shape="circle" size="2.5rem" />
            <Skeleton height="14rem" />
            <Skeleton width="70%" height="1.4rem" />
            <Skeleton width="90%" />
          </div>
        </div>

        <div v-else-if="items.length === 0 && done" class="empty">
          <p>{{ t('home.empty') }}</p>
          <RouterLink v-if="canCreate" v-slot="{ navigate, href }" :to="{ name: 'project-new' }" custom>
            <Button as="a" :href="href" :label="t('home.createFirst')" @click="navigate" />
          </RouterLink>
        </div>

        <ul v-else class="list" :aria-busy="loading">
          <li v-for="project in items" :key="project.id">
            <ProjectCard :project="project" />
          </li>
        </ul>

        <div ref="sentinel" class="sentinel" aria-hidden="true" />

        <div class="status">
          <ProgressSpinner v-if="loading && !firstLoad" style="width: 2rem; height: 2rem" :aria-label="t('home.loading')" />
          <template v-if="failed">
            <Message severity="error" :closable="false">{{ t('home.loadFailed') }}</Message>
            <Button :label="t('home.retry')" severity="secondary" @click="feed.loadMore()" />
          </template>
          <p v-else-if="done && items.length > 0" class="end">{{ t('home.end') }}</p>
        </div>
        <p class="sr-only" aria-live="polite">{{ announcement }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home {
  max-width: 60rem;
  margin: 0 auto;
  padding: 16px;
}
.layout {
  display: grid;
  grid-template-columns: minmax(0, 600px) 320px;
  grid-template-areas: 'feed side';
  justify-content: center;
  gap: 32px;
  align-items: start;
}
.feed {
  grid-area: feed;
  min-width: 0;
}
.side {
  grid-area: side;
  display: flex;
  flex-direction: column;
  gap: 20px;
  position: sticky;
  top: 80px;
}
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
  margin: 0;
  font-size: var(--nido-fs-sm);
  font-weight: 700;
}
.hint {
  margin: 0;
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-xs);
}
.me {
  display: flex;
  align-items: center;
  gap: 12px;
}
.me-text {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.label {
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-xs);
}
.availability {
  font-size: var(--nido-fs-xs);
  color: var(--nido-text-muted);
}
.availability.DISPONIBILE {
  color: var(--nido-success-text);
}
.avatar {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--nido-violet-soft);
  color: var(--nido-text);
  font-size: var(--nido-fs-sm);
  font-weight: 600;
}
.avatar.big {
  width: 48px;
  height: 48px;
  background: var(--nido-accent-soft);
  font-size: var(--nido-fs-lg);
}
.avatar img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}
.avatar .dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
}
.update,
.change {
  border-radius: 12px;
  background: var(--nido-accent-soft);
  color: var(--nido-accent);
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  text-align: center;
  text-decoration: none;
}
.update {
  padding: 8px 16px;
}
.change {
  padding: 6px 12px;
}
.update:focus-visible,
.change:focus-visible,
.people a:focus-visible,
.skills a:focus-visible {
  outline: 2px solid var(--nido-accent);
  outline-offset: 2px;
}
.people,
.skills {
  list-style: none;
  margin: 0;
  padding: 0;
}
.people {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.people li {
  display: flex;
  align-items: center;
  gap: 10px;
}
.person {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-size: var(--nido-fs-sm);
}
.people a {
  color: var(--nido-accent);
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  text-decoration: none;
}
.skills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.skills a {
  display: inline-block;
  padding: 5px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-chip-bg);
  color: var(--nido-text);
  font-size: var(--nido-fs-xs);
  font-weight: 500;
  text-decoration: none;
}
.skills a:hover {
  background: var(--nido-muted-bg);
}
.mobile-only {
  display: none;
}

/* Mobile (frame 01): solo "Il tuo stato" sopra il feed, con "Cambia". */
@media (max-width: 64rem) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'side' 'feed';
    gap: 16px;
  }
  .side {
    position: static;
  }
  .extra,
  .desktop-only {
    display: none;
  }
  .mobile-only {
    display: inline-block;
  }
  .avatar.big {
    width: 40px;
    height: 40px;
    font-size: var(--nido-fs-sm);
  }
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.skeleton {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 1rem;
}
.empty {
  text-align: center;
  padding: 3rem 1rem;
}
.sentinel {
  height: 1px;
}
.status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem 0 2rem;
}
.end {
  color: var(--p-text-muted-color);
  margin: 0;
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
