<script setup lang="ts">
// U2 · Home (RF-08): feed dei progetti dai più recenti, 10 alla volta con scroll infinito.
import Button from 'primevue/button';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import Skeleton from 'primevue/skeleton';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { getMyProfile, type Profile } from '@/api/profile';
import { getFeed } from '@/api/projects';
import AvailabilityDot from '@/components/AvailabilityDot.vue';
import { describeAvailability } from '@/components/profile/availability';
import ProjectCard from '@/components/projects/ProjectCard.vue';
import { useAuthStore } from '@/stores/auth';
import { useFeed } from './feed';

const { t } = useI18n();
const auth = useAuthStore();
const feed = useFeed((cursor) => getFeed(cursor));
const { items, done, loading, failed, lastLoaded } = feed;

const firstLoad = computed(() => loading.value && items.value.length === 0);
const canCreate = computed(() => auth.user?.role !== 'ADMIN');

/** RF-07: riga "Il tuo stato · Cambia" (non per l'admin). Se non si carica, la riga non compare. */
const me = ref<Profile | null>(null);
const myStatus = computed(() => (me.value ? describeAvailability(me.value, t) : ''));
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

    <p v-if="me" class="my-status">
      <AvailabilityDot :value="me.availability" />
      <span class="my-status-text"><strong>{{ t('home.myStatus') }}:</strong> {{ myStatus }}</span>
      <RouterLink :to="{ name: 'profile-edit', hash: '#disponibilita' }" class="change">
        {{ t(me.availability === 'DA_AGGIORNARE' ? 'profile.status.set' : 'profile.status.change') }}
      </RouterLink>
    </p>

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
  </section>
</template>

<style scoped>
.home {
  max-width: 38rem;
  margin: 0 auto;
  padding: 1rem;
}
.my-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0 0 1rem;
  padding: 0.6rem 0.9rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.75rem;
  font-size: 0.95rem;
}
.my-status-text {
  flex: 1 1 12rem;
}
.change {
  margin-left: auto;
  font-weight: 600;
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
