<script setup lang="ts">
/** Post del feed (U2): proprietario, copertina, titolo, stato, inizio della descrizione, ruoli aperti. */
import Button from 'primevue/button';
import Tag from 'primevue/tag';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ProjectCard } from '@/api/projects';
import StatusTag from '@/components/StatusTag.vue';
import UserChip from '@/components/UserChip.vue';
import { useAuthStore } from '@/stores/auth';
import { relativeTime } from '@/utils/relative-time';

const props = defineProps<{ project: ProjectCard }>();
const { t } = useI18n();
const auth = useAuthStore();

const detail = computed(() => ({ name: 'project-detail', params: { id: props.project.id } }));
const titleId = computed(() => `project-${props.project.id}-title`);
/** "Candidati" solo per chi può candidarsi: non il proprietario, non l'admin. */
const canApply = computed(
  () =>
    props.project.openRoles.length > 0 &&
    auth.user?.role !== 'ADMIN' &&
    auth.user?.id !== props.project.owner.id,
);
const firstRole = computed(() => props.project.openRoles.find((r) => r.matchesMe) ?? props.project.openRoles[0]);

const copied = ref(false);
async function copyLink() {
  const url = new URL(`/progetti/${props.project.id}`, window.location.origin).toString();
  try {
    await navigator.clipboard.writeText(url);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2500);
  } catch {
    window.prompt(t('projects.card.copyPrompt'), url);
  }
}
</script>

<template>
  <article class="card" :aria-labelledby="titleId">
    <header class="head">
      <UserChip :user="project.owner" :subtitle="relativeTime(project.createdAt)" />
      <Tag v-if="project.hidden" :value="t('projects.hidden')" severity="danger" />
    </header>

    <RouterLink v-if="project.imageUrl" :to="detail" class="cover" tabindex="-1" aria-hidden="true">
      <img :src="project.imageUrl" alt="" loading="lazy">
    </RouterLink>

    <div class="body">
      <div class="title-row">
        <h2 :id="titleId">
          <RouterLink :to="detail">{{ project.title }}</RouterLink>
        </h2>
        <StatusTag :status="project.status" />
      </div>
      <p class="description">{{ project.description }}</p>

      <section v-if="project.openRoles.length" class="roles" :aria-label="t('projects.card.openRoles')">
        <h3>{{ t('projects.card.openRoles') }}</h3>
        <ul>
          <li v-for="role in project.openRoles" :key="role.id" :class="{ match: role.matchesMe }">
            <span v-if="role.matchesMe" class="match-label">{{ t('projects.matchesMe') }} ·</span>
            {{ role.title }}
            <span class="seats">{{ t('projects.seatsFree', { free: role.seatsFree, total: role.seats }) }}</span>
          </li>
        </ul>
      </section>
    </div>

    <footer class="actions">
      <RouterLink
        v-if="canApply && firstRole"
        v-slot="{ navigate, href }"
        :to="{ ...detail, query: { ruolo: firstRole.id } }"
        custom
      >
        <Button as="a" :href="href" :label="t('projects.card.apply')" @click="navigate" />
      </RouterLink>
      <RouterLink v-slot="{ navigate, href }" :to="detail" custom>
        <Button
          as="a"
          :href="href"
          :label="t('projects.card.details')"
          :aria-label="t('projects.card.detailsOf', { title: project.title })"
          severity="secondary"
          outlined
          @click="navigate"
        />
      </RouterLink>
      <Button
        :label="copied ? t('projects.card.copied') : t('projects.card.copyLink')"
        severity="secondary"
        text
        @click="copyLink"
      />
    </footer>
  </article>
</template>

<style scoped>
.card {
  border: 1px solid var(--p-content-border-color);
  border-radius: 1rem;
  background: var(--p-content-background);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  padding: 0.9rem 1rem;
}
.cover img {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
}
.body {
  padding: 0.9rem 1rem 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}
h2 {
  margin: 0;
  font-size: 1.2rem;
}
h2 a {
  color: inherit;
  text-decoration: none;
}
h2 a:hover,
h2 a:focus-visible {
  text-decoration: underline;
}
.description {
  margin: 0;
  color: var(--p-text-muted-color);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: pre-line;
}
.roles h3 {
  margin: 0.25rem 0 0.4rem;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--p-text-muted-color);
}
.roles ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.roles li {
  border-radius: 999px;
  padding: 0.25rem 0.7rem;
  font-size: 0.85rem;
  background: var(--p-surface-100);
  color: var(--p-surface-800);
}
.roles li.match {
  background: var(--p-primary-100);
  color: var(--p-primary-800);
  font-weight: 600;
}
.seats {
  margin-left: 0.35rem;
  opacity: 0.8;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 1rem;
}
</style>
