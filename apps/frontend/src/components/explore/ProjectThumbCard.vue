<script setup lang="ts">
/** Miniatura di Esplora › Progetti (design Figma "Miniatura progetto"): immagine, ruoli aperti, titolo, stato. */
import { useI18n } from 'vue-i18n';
import MaskIcon from '@/components/layout/MaskIcon.vue';
import usersIcon from '@/assets/icons/users.svg';
import type { ProjectThumb } from '@/api/search';
import StatusTag from '@/components/StatusTag.vue';

defineProps<{ project: ProjectThumb }>();
const { t } = useI18n();
</script>

<template>
  <RouterLink :to="{ name: 'project-detail', params: { id: project.id } }" class="thumb">
    <span class="image">
      <img v-if="project.imageUrl" :src="project.imageUrl" alt="" loading="lazy">
      <span v-else class="placeholder" aria-hidden="true">{{ project.title.charAt(0).toUpperCase() }}</span>
      <span v-if="project.openRoles > 0" class="roles">
        <MaskIcon :src="usersIcon" :size="12" />
        {{ t('explore.projects.openRoles', project.openRoles) }}
      </span>
    </span>
    <span class="title">{{ project.title }}</span>
    <span class="tags">
      <StatusTag :status="project.status" />
      <span v-if="project.hidden" class="hidden-tag">{{ t('projects.hidden') }}</span>
    </span>
  </RouterLink>
</template>

<style scoped>
.thumb {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}
.thumb:focus-visible {
  outline: 2px solid var(--nido-accent);
  outline-offset: 4px;
  border-radius: 16px;
}
.image {
  position: relative;
  display: block;
  aspect-ratio: 165 / 150;
  border-radius: 16px;
  overflow: hidden;
  background: var(--nido-muted-bg);
}
.image > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.placeholder {
  display: grid;
  place-items: center;
  height: 100%;
  font-size: var(--nido-fs-2xl);
  font-weight: 700;
  color: var(--nido-text-muted);
}
.roles {
  position: absolute;
  left: 8px;
  bottom: 8px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-violet-soft);
  color: var(--nido-violet-text);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
}
.title {
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  color: var(--nido-text);
  overflow-wrap: anywhere;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.hidden-tag {
  padding: 4px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-neutral-soft);
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
}
</style>
