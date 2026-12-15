<script setup lang="ts">
/**
 * Icona del design Figma a un solo colore (tratto), usata come maschera CSS:
 * il disegno è il file SVG originale, il colore è quello del testo (`currentColor`),
 * così la stessa icona è grigia nelle voci normali e arancio in quella attiva. Sempre decorativa.
 */
import { computed } from 'vue';

const props = defineProps<{ src: string; size: number }>();

// Tra virgolette: Vite incorpora gli SVG piccoli come `data:` URL, che senza virgolette non valgono in `url()`.
const style = computed(() => ({ width: `${props.size}px`, height: `${props.size}px`, '--icon': `url("${props.src}")` }));
</script>

<template>
  <span class="icon" aria-hidden="true" :style="style" />
</template>

<style scoped>
.icon {
  display: inline-block;
  flex: none;
  background-color: currentColor;
  mask-image: var(--icon);
  -webkit-mask-image: var(--icon);
  mask-size: contain;
  mask-repeat: no-repeat;
  mask-position: center;
  -webkit-mask-size: contain;
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-position: center;
}
</style>
