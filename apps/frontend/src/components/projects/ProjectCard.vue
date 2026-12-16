<script setup lang="ts">
/**
 * Post del feed (U2), come il frame Figma D1/01: proprietario, copertina con lo stato sopra, titolo,
 * inizio della descrizione, ruoli aperti come pillole viola (piena con ★ se "adatto a te"), azioni.
 */
import Button from 'primevue/button';
import Tag from 'primevue/tag';
import { computed, ref } from 'vue';
import MaskIcon from '@/components/layout/MaskIcon.vue';
import linkIcon from '@/assets/icons/link.svg';
import starWhite from '@/assets/icons/star-white.svg';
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
      <UserChip :user="project.owner" :subtitle="relativeTime(project.createdAt)" class="owner" />
      <Tag v-if="project.hidden" :value="t('projects.hidden')" severity="danger" />
    </header>

    <div class="cover" :class="{ empty: !project.imageUrl }">
      <RouterLink v-if="project.imageUrl" :to="detail" tabindex="-1" aria-hidden="true">
        <img :src="project.imageUrl" alt="" loading="lazy">
      </RouterLink>
      <StatusTag :status="project.status" class="status" />
    </div>

    <h2 :id="titleId" class="title">
      <RouterLink :to="detail">{{ project.title }}</RouterLink>
    </h2>
    <p class="description">{{ project.description }}</p>

    <section v-if="project.openRoles.length" class="roles" :aria-label="t('projects.card.openRoles')">
      <h3>{{ t('projects.card.openRoles') }}</h3>
      <ul>
        <li v-for="role in project.openRoles" :key="role.id" :class="{ match: role.matchesMe }">
          <img v-if="role.matchesMe" :src="starWhite" alt="" width="12" height="12">
          <span v-if="role.matchesMe" class="sr-only">{{ t('projects.matchesMe') }}:</span>
          <strong>{{ role.title }}</strong>
          <span>{{ t('projects.seatsFree', { free: role.seatsFree, total: role.seats }) }}</span>
        </li>
      </ul>
    </section>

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
      <button type="button" class="copy" @click="copyLink">
        <MaskIcon :src="linkIcon" :size="16" />
        {{ copied ? t('projects.card.copied') : t('projects.card.copyLink') }}
      </button>
    </footer>
  </article>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border: 1px solid var(--nido-border);
  border-radius: var(--nido-radius-card);
  background: var(--nido-surface);
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.owner :deep(.p-avatar) {
  width: 40px;
  height: 40px;
  background: var(--nido-success-soft);
  font-size: var(--nido-fs-sm);
  font-weight: 600;
}
.cover {
  position: relative;
  border-radius: 16px;
  overflow: hidden;
}
.cover img {
  display: block;
  width: 100%;
  aspect-ratio: 568 / 320;
  object-fit: cover;
}
.cover.empty {
  min-height: 0;
}
.cover .status {
  position: absolute;
  top: 12px;
  left: 12px;
}
.cover.empty .status {
  position: static;
}
.title {
  margin: 0;
  font-size: var(--nido-fs-lg);
  font-weight: 700;
}
.title a {
  color: var(--nido-text);
  text-decoration: none;
}
.title a:hover,
.title a:focus-visible {
  text-decoration: underline;
}
.description {
  margin: 0;
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-sm);
  line-height: 20px;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: pre-line;
}
.roles h3 {
  margin: 0 0 6px;
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-xs);
  font-weight: 600;
}
.roles ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.roles li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-violet-soft);
  color: var(--nido-violet-text);
  font-size: var(--nido-fs-xs);
}
.roles li strong {
  font-weight: 600;
}
.roles li.match {
  background: var(--nido-violet);
  color: var(--nido-on-accent);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.copy {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--nido-text);
  font: inherit;
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  cursor: pointer;
}
.copy:hover {
  background: var(--nido-bg);
}
.copy:focus-visible {
  outline: 2px solid var(--nido-accent);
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
