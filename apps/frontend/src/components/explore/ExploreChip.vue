<script setup lang="ts">
/**
 * Pillola dei filtri di Esplora (design Figma, "Tag/…"): scura con ✓ quando è attiva.
 * - `kind="toggle"`: si accende e si spegne (aria-pressed).
 * - `kind="menu"`: apre un pannello con la scelta (aria-haspopup, freccia ▾).
 */
import checkWhite from '@/assets/icons/check-white.svg';

defineProps<{ label: string; active: boolean; kind: 'toggle' | 'menu'; expanded?: boolean; controls?: string }>();
defineEmits<{ click: [event: MouseEvent] }>();
</script>

<template>
  <button
    type="button"
    class="chip"
    :class="{ active }"
    :aria-pressed="kind === 'toggle' ? active : undefined"
    :aria-haspopup="kind === 'menu' ? 'dialog' : undefined"
    :aria-expanded="kind === 'menu' ? Boolean(expanded) : undefined"
    :aria-controls="kind === 'menu' ? controls : undefined"
    @click="$emit('click', $event)"
  >
    <img v-if="active" :src="checkWhite" alt="" width="12" height="12">
    <span>{{ label }}</span>
    <span v-if="kind === 'menu'" class="caret" aria-hidden="true">▾</span>
  </button>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  padding: 6px 10px;
  border: 1px solid var(--nido-border);
  border-radius: var(--nido-radius-pill);
  background: var(--nido-surface);
  color: var(--nido-text);
  font: inherit;
  font-size: var(--nido-fs-xs);
  font-weight: 500;
  line-height: normal;
  white-space: nowrap;
  cursor: pointer;
}
.chip.active {
  background: var(--nido-text);
  border-color: var(--nido-text);
  color: var(--nido-on-accent);
}
.chip:focus-visible {
  outline: 2px solid var(--nido-accent);
  outline-offset: 2px;
}
.caret {
  font-size: var(--nido-fs-2xs);
}
</style>
