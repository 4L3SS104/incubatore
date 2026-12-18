<script setup lang="ts">
/**
 * Risultato di Esplora › Persone (design Figma "Risultato persona"): avatar con pallino, nome, tag Docente,
 * percorso e disponibilità, competenze (verdi con ✓ se dimostrate), miniature delle prove.
 * Il bottone chat del design non c'è: la chat è un extra non ancora fatto.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import MaskIcon from '@/components/layout/MaskIcon.vue';
import checkGreen from '@/assets/icons/check-green.svg';
import type { PersonResult } from '@/api/search';
import AvailabilityDot from '@/components/AvailabilityDot.vue';

const props = defineProps<{ person: PersonResult }>();
const { t } = useI18n();

/** Colori pastello degli avatar senza foto (dal design), scelti in modo fisso a partire dall'id. */
const AVATAR_COLORS = [1, 2, 3, 4].map((n) => `var(--nido-avatar-${n})`);
const avatarColor = computed(
  () => AVATAR_COLORS[[...props.person.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % AVATAR_COLORS.length],
);
const name = computed(() => `${props.person.firstName} ${props.person.lastName}`);
const initials = computed(() => `${props.person.firstName[0] ?? ''}${props.person.lastName[0] ?? ''}`.toUpperCase());
const subtitle = computed(() =>
  [props.person.studyPath?.name, t(`availability.${props.person.availability}`)].filter(Boolean).join(' · '),
);
const titleId = computed(() => `person-${props.person.id}-name`);
</script>

<template>
  <article class="card" :aria-labelledby="titleId">
    <div class="head">
      <span class="avatar" :style="{ background: avatarColor }">
        <img v-if="person.avatarUrl" :src="person.avatarUrl" alt="">
        <span v-else aria-hidden="true">{{ initials }}</span>
        <AvailabilityDot class="dot" :value="person.availability" />
      </span>
      <div class="text">
        <h2 :id="titleId" class="name">
          <RouterLink :to="{ name: 'user-profile', params: { id: person.id } }">{{ name }}</RouterLink>
          <span v-if="person.role === 'DOCENTE'" class="teacher">{{ t('userChip.teacher') }}</span>
        </h2>
        <p class="subtitle">{{ subtitle }}</p>
      </div>
    </div>

    <ul v-if="person.skills.length" class="skills" :aria-label="t('explore.people.skills')">
      <li v-for="skill in person.skills" :key="skill.skillId" :class="{ proven: skill.proven }">
        <MaskIcon v-if="skill.proven" :src="checkGreen" :size="12" />
        {{ t('explore.people.skill', { skill: skill.name, level: t(`skillLevel.${skill.level}`) }) }}
        <span v-if="skill.proven" class="sr-only">({{ t('explore.people.proven') }})</span>
      </li>
    </ul>

    <div v-if="person.proofThumbnails.length" class="proofs">
      <ul class="thumbnails" :aria-label="t('explore.people.proofs', { name })">
        <li v-for="proof in person.proofThumbnails" :key="proof.id">
          <img :src="proof.imageUrl" alt="" loading="lazy" width="40" height="40">
        </li>
      </ul>
      <span class="count">{{ t('explore.people.proofsCount', person.proofThumbnails.length) }}</span>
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
  gap: 12px;
}
.avatar {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  font-size: var(--nido-fs-lg);
  font-weight: 600;
  color: var(--nido-on-light); /* sfondo pastello: testo scuro */
}
.avatar img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}
.dot {
  position: absolute;
  right: -1px;
  bottom: -1px;
}
.text {
  min-width: 0;
}
.name {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: var(--nido-fs-md);
  font-weight: 700;
}
.name a {
  color: var(--nido-text);
  text-decoration: none;
}
.name a:hover,
.name a:focus-visible {
  text-decoration: underline;
}
.teacher {
  padding: 1px 6px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-violet-soft);
  color: var(--nido-violet-text);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
}
.subtitle {
  margin: 2px 0 0;
  font-size: var(--nido-fs-xs);
  color: var(--nido-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.skills,
.thumbnails {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.skills li {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-chip-bg);
  color: var(--nido-text);
  font-size: var(--nido-fs-xs);
  font-weight: 500;
}
.skills li.proven {
  background: var(--nido-success-soft);
  color: var(--nido-success-text);
}
.proofs {
  display: flex;
  align-items: center;
  gap: 6px;
}
.thumbnails img {
  display: block;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  object-fit: cover;
}
.count {
  font-size: var(--nido-fs-xs);
  color: var(--nido-text-muted);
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
