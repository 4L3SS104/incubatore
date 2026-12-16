<script setup lang="ts">
/**
 * Pallino di disponibilità (RF-07). Il colore non è l'unica informazione:
 * dentro c'è un simbolo diverso per stato e il lettore di schermo legge il testo.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Availability } from '@/api/projects';

const props = defineProps<{ value: Availability }>();
const { t } = useI18n();

const SYMBOL: Record<Availability, string> = {
  DISPONIBILE: '✓',
  POCO_DISPONIBILE: '–',
  NON_DISPONIBILE: '✕',
  DA_AGGIORNARE: '?',
};
const label = computed(() => t(`availability.${props.value}`));
</script>

<template>
  <span class="dot" :class="value" :title="label">
    <span aria-hidden="true">{{ SYMBOL[value] }}</span>
    <span class="sr-only">{{ label }}</span>
  </span>
</template>

<style scoped>
.dot {
  display: inline-grid;
  place-items: center;
  width: 0.95rem;
  height: 0.95rem;
  border-radius: 50%;
  font-size: var(--nido-fs-2xs);
  font-weight: 700;
  line-height: 1;
  color: var(--nido-on-accent);
  border: 2px solid var(--p-content-background);
  flex: none;
}
.DISPONIBILE {
  background: var(--nido-success);
}
.POCO_DISPONIBILE {
  background: var(--nido-warn);
  color: var(--nido-on-light);
}
.NON_DISPONIBILE {
  background: var(--nido-danger);
}
.DA_AGGIORNARE {
  background: var(--nido-text-subtle);
  color: var(--nido-on-light);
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
