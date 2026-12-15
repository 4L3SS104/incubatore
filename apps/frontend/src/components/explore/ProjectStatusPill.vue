<script setup lang="ts">
/** Stato del progetto come nel design Figma ("Tag/Aperto"): pallino colorato più il testo, che c'è sempre. */
import { useI18n } from 'vue-i18n';
import type { ProjectStatus } from '@/api/projects';

defineProps<{ status: ProjectStatus }>();
const { t } = useI18n();
</script>

<template>
  <span class="pill" :class="status">
    <span class="dot" aria-hidden="true" />
    {{ t(`projectStatus.${status}`) }}
  </span>
</template>

<style scoped>
.pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--nido-radius-pill);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}
.APERTO {
  background: var(--nido-success-soft);
  color: var(--nido-success);
}
.IN_LAVORAZIONE {
  background: var(--nido-warn-soft);
  color: var(--nido-warn);
}
.CONCLUSO {
  background: var(--nido-neutral-soft);
  color: var(--nido-text-muted);
}
</style>
