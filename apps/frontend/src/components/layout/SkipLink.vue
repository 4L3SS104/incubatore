<script setup lang="ts">
/**
 * "Salta al contenuto": primo elemento raggiungibile con Tab, nascosto finché non ha il focus.
 * Porta il focus su `<main id="contenuto">` saltando la barra in alto (WCAG 2.4.1).
 * Il focus si sposta a mano: un link `#contenuto` cambierebbe l'URL e lo vedrebbe il router.
 */
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

function skip() {
  document.getElementById('contenuto')?.focus();
}
</script>

<template>
  <a href="#contenuto" class="skip-link" @click.prevent="skip">{{ t('nav.skipToContent') }}</a>
</template>

<style scoped>
.skip-link {
  position: fixed;
  top: 8px;
  left: 8px;
  z-index: 1000;
  padding: 10px 16px;
  border-radius: 12px;
  background: var(--nido-accent);
  color: var(--nido-on-accent);
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  text-decoration: none;
  transform: translateY(-200%);
}
.skip-link:focus {
  transform: none;
}
</style>
