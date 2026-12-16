<script setup lang="ts">
/** Candidatura ricevuta (Casella e scheda Candidature): candidato, competenze per il ruolo, messaggio, Accetta / Rifiuta. */
import Button from 'primevue/button';
import Tag from 'primevue/tag';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { SkillLevel } from '@/api/projects';
import { type Application, daysLeft } from '@/api/requests';
import UserChip from '@/components/UserChip.vue';
import { relativeTime } from '@/utils/relative-time';

const props = defineProps<{ application: Application; showProject?: boolean }>();
const emit = defineEmits<{ accept: []; reject: [] }>();
const { t } = useI18n();

const RANK: Record<SkillLevel, number> = { BASE: 1, INTERMEDIO: 2, AVANZATO: 3 };
const skills = computed(() =>
  props.application.applicantSkills.map((s) => ({
    ...s,
    ok: s.level !== null && RANK[s.level] >= RANK[s.minLevel ?? 'BASE'],
  })),
);
const name = computed(() => `${props.application.applicant.firstName} ${props.application.applicant.lastName}`);
</script>

<template>
  <article class="card" :aria-label="t('requests.received.cardLabel', { name, role: application.role.title })">
    <div class="top">
      <UserChip :user="application.applicant" :subtitle="relativeTime(application.createdAt)" />
      <Tag :value="application.role.title" severity="info" />
    </div>
    <p v-if="showProject" class="project">
      <RouterLink v-if="application.project.available" :to="{ name: 'project-detail', params: { id: application.project.id } }">
        {{ application.project.title }}
      </RouterLink>
      <span v-else>{{ application.project.title }}</span>
    </p>
    <ul v-if="skills.length" class="skills" :aria-label="t('requests.received.skillsLabel')">
      <li v-for="s in skills" :key="s.skillId" :class="{ ok: s.ok }">
        <span aria-hidden="true">{{ s.ok ? '✓' : '·' }}</span>
        {{ s.name }}: {{ s.level ? t(`skillLevel.${s.level}`) : t('requests.received.noSkill') }}
        <span v-if="s.proven"> ({{ t('profile.proven') }})</span>
        <span class="sr-only">{{ s.ok ? t('requests.received.meets') : t('requests.received.notMeets') }}</span>
      </li>
    </ul>
    <blockquote class="message">{{ application.message }}</blockquote>
    <div class="bottom">
      <small class="muted">{{ t('requests.expiresIn', daysLeft(application.expiresAt)) }}</small>
      <span class="spacer" />
      <Button
        :label="t('requests.reject')"
        :aria-label="t('requests.received.rejectOf', { name })"
        severity="secondary"
        outlined
        size="small"
        @click="emit('reject')"
      />
      <Button :label="t('requests.accept')" :aria-label="t('requests.received.acceptOf', { name })" size="small" @click="emit('accept')" />
    </div>
  </article>
</template>

<style scoped>
.card {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.9rem;
  padding: 0.9rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.top,
.bottom {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.top {
  justify-content: space-between;
}
.project {
  margin: 0;
  font-weight: 600;
}
.skills {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.9rem;
  font-size: var(--nido-fs-sm);
  color: var(--p-text-muted-color);
}
.skills .ok {
  color: var(--nido-success-text);
}
.message {
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-left: 3px solid var(--p-content-border-color);
  white-space: pre-line;
}
.spacer {
  flex: 1;
}
.muted {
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
</style>
