<script setup lang="ts">
/**
 * Risultato di Esplora › Ruoli aperti (design Figma "Risultato ruolo"): progetto, ruolo, "Adatto a te",
 * competenze con il livello minimo, posti liberi, Candidati (o "Candidatura inviata").
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import MaskIcon from '@/components/layout/MaskIcon.vue';
import starIcon from '@/assets/icons/star.svg';
import type { RoleResult } from '@/api/search';

const props = defineProps<{ role: RoleResult }>();
defineEmits<{ apply: [role: RoleResult] }>();
const { t } = useI18n();

const MAX_DOTS = 8;
/** Un pallino per posto: pieno = occupato, vuoto = libero (il testo accanto dice la stessa cosa). */
const dots = computed(() =>
  Array.from({ length: Math.min(props.role.seats, MAX_DOTS) }, (_, i) => i < props.role.seatsTaken),
);
const titleId = computed(() => `role-${props.role.id}-title`);
</script>

<template>
  <article class="card" :aria-labelledby="titleId">
    <div class="head">
      <span class="image">
        <img v-if="role.project.imageUrl" :src="role.project.imageUrl" alt="" loading="lazy">
        <span v-else aria-hidden="true">{{ role.project.title.charAt(0).toUpperCase() }}</span>
      </span>
      <div class="text">
        <h2 :id="titleId" class="title">{{ role.title }}</h2>
        <RouterLink :to="{ name: 'project-detail', params: { id: role.project.id } }" class="project">
          {{ role.project.title }}
        </RouterLink>
        <span v-if="role.matchesMe" class="fits">
          <MaskIcon :src="starIcon" :size="12" />
          {{ t('projects.matchesMe') }}
        </span>
      </div>
    </div>

    <ul v-if="role.skills.length" class="skills" :aria-label="t('explore.roles.skills')">
      <li v-for="skill in role.skills" :key="skill.skillId">
        {{
          skill.minLevel
            ? t('explore.roles.skillMin', { skill: skill.name, level: t(`skillLevel.${skill.minLevel}`) })
            : t('explore.roles.skillAny', { skill: skill.name })
        }}
      </li>
    </ul>

    <div class="foot">
      <span class="seats">
        <span class="dots" aria-hidden="true">
          <span v-for="(taken, i) in dots" :key="i" class="seat" :class="{ taken }" />
        </span>
        {{ t('explore.roles.seatsFree', { free: role.seatsFree, total: role.seats }) }}
      </span>
      <button
        v-if="role.canApply"
        type="button"
        class="apply"
        :aria-label="t('requests.apply.buttonFor', { role: role.title })"
        @click="$emit('apply', role)"
      >
        {{ t('requests.apply.button') }}
      </button>
      <span v-else-if="role.applied" class="applied">{{ t('explore.roles.applied') }}</span>
    </div>
  </article>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--nido-border);
  border-radius: var(--nido-radius-card);
  background: var(--nido-surface);
}
.head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.image {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  overflow: hidden;
  background: var(--nido-muted-bg);
  font-weight: 700;
  color: var(--nido-text-muted);
}
.image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
}
.title {
  margin: 0;
  font-size: var(--nido-fs-md);
  font-weight: 700;
  color: var(--nido-text);
}
.project {
  font-size: var(--nido-fs-xs);
  color: var(--nido-text-muted);
  text-decoration: none;
}
.project:hover,
.project:focus-visible {
  text-decoration: underline;
}
.fits {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-accent-soft);
  color: var(--nido-accent);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
}
.skills {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.skills li {
  padding: 4px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-chip-bg);
  color: var(--nido-text);
  font-size: var(--nido-fs-xs);
  font-weight: 500;
}
.foot {
  display: flex;
  align-items: center;
  gap: 8px;
}
.seats {
  flex: 1;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--nido-violet-text);
  font-size: var(--nido-fs-xs);
  font-weight: 500;
}
.dots {
  display: inline-flex;
  gap: 3px;
}
.seat {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  border: 1.5px solid var(--nido-violet);
  box-sizing: border-box;
}
.seat.taken {
  background: var(--nido-violet);
}
.apply {
  padding: 8px 14px;
  border: 0;
  border-radius: 12px;
  background: var(--nido-accent);
  color: var(--nido-on-accent);
  font: inherit;
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  cursor: pointer;
}
.apply:focus-visible {
  outline: 2px solid var(--nido-text);
  outline-offset: 2px;
}
.applied {
  padding: 6px 12px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-violet-soft);
  color: var(--nido-violet-text);
  font-size: var(--nido-fs-xs);
  font-weight: 600;
}
</style>
