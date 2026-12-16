<script setup lang="ts">
/** Persona in breve: avatar con iniziali e pallino di disponibilità, nome, tag Docente, riga facoltativa sotto. */
import Avatar from 'primevue/avatar';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { UserChipData } from '@/api/projects';
import AvailabilityDot from './AvailabilityDot.vue';

const props = defineProps<{ user: UserChipData; subtitle?: string }>();
const { t } = useI18n();

const name = computed(() => `${props.user.firstName} ${props.user.lastName}`);
const initials = computed(() => `${props.user.firstName[0] ?? ''}${props.user.lastName[0] ?? ''}`.toUpperCase());
</script>

<template>
  <span class="chip">
    <span class="avatar">
      <Avatar v-if="user.avatarUrl" :image="user.avatarUrl" shape="circle" aria-hidden="true" />
      <Avatar v-else :label="initials" shape="circle" aria-hidden="true" />
      <AvailabilityDot class="availability" :value="user.availability" />
    </span>
    <span class="text">
      <span class="name">
        <RouterLink :to="{ name: 'user-profile', params: { id: user.id } }">{{ name }}</RouterLink>
        <span v-if="user.role === 'DOCENTE'" class="teacher">{{ t('userChip.teacher') }}</span>
      </span>
      <span v-if="subtitle" class="subtitle">{{ subtitle }}</span>
    </span>
  </span>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
}
.avatar {
  position: relative;
  flex: none;
}
.availability {
  position: absolute;
  right: -0.15rem;
  bottom: -0.15rem;
}
.text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.name {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 600;
}
.name a {
  color: inherit;
  text-decoration: none;
}
.name a:hover,
.name a:focus-visible {
  text-decoration: underline;
}
/* Tag "Docente" come nel design Figma: pillola viola. */
.teacher {
  padding: 1px 6px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-violet-soft);
  color: var(--nido-violet-text);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
}
.subtitle {
  font-size: var(--nido-fs-sm);
  color: var(--p-text-muted-color);
}
</style>
